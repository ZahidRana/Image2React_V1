import cv2
import numpy as np
import base64
import re
import os
import json
from dotenv import load_dotenv
from google import genai
from google.genai import types
from ultralytics import YOLO
from ingest import ingest_and_normalize, IngestError
from probe import run_complexity_probe
from tiling import run_tiled_multiscale_detection

ENV_PATH = os.path.join(os.path.dirname(__file__), ".env")
load_dotenv(dotenv_path=ENV_PATH)

# 4-class configuration matching newly trained YOLOv8 model schema[cite: 10]
CLASSES = ['button', 'field', 'text', 'image']

# Global model cache to avoid reloading model on every request[cite: 10]
_LOADED_MODEL = None
_LOADED_WEIGHTS_PATH = None

def get_yolo_model(weights_path: str):
    global _LOADED_MODEL, _LOADED_WEIGHTS_PATH
    if _LOADED_MODEL is None or _LOADED_WEIGHTS_PATH != weights_path:
        if not weights_path or not os.path.exists(weights_path):
            weights_path = os.path.join(os.path.dirname(__file__), "weights", "best.pt")
        print(f"✅ Loading YOLO model from: {weights_path}")
        _LOADED_MODEL = YOLO(weights_path)
        _LOADED_WEIGHTS_PATH = weights_path
    return _LOADED_MODEL

def verify_stage0(
    image_bytes: bytes,
    weights_path: str = "weights/best.pt",
    use_probe: bool = True,
    use_tiling: bool = True
) -> dict:
    """
    Fast verification function:
    - Runs Stage 0 (Ingest & Normalize)
    - Runs Stage 1 (Complexity Probe)
    - Runs Stage 2 (Tiled Multi-Scale Detection)
    - Bypasses Gemini API call entirely for instantaneous verification
    """
    # ---- STAGE 0: Ingest & Normalize ----
    img, metadata = ingest_and_normalize(image_bytes)

    # Load cached local detector
    model = get_yolo_model(weights_path)

    # ---- STAGE 1: Complexity Probe ----
    stage1_probe = run_complexity_probe(img, metadata, model, use_probe=use_probe)

    # ---- STAGE 2: Tiled Multi-Scale Detection ----
    stage2_results = run_tiled_multiscale_detection(
        img_bgr=img,
        metadata=metadata,
        stage1_probe=stage1_probe,
        model=model,
        use_tiling=use_tiling
    )

    merged_detections = stage2_results["merged_detections"]

    return {
        "status": "stages_0_1_2_verified",
        "stage0_metadata": metadata,
        "stage1_probe": stage1_probe,
        "stage2_detection": {
            "tiles_processed": stage2_results["tiles_processed"],
            "global_detections_count": stage2_results["global_detections_count"],
            "tile_detections_count": stage2_results["tile_detections_count"],
            "total_merged_count": len(merged_detections)
        },
        "detection_count": len(merged_detections),
        "detections_sample": merged_detections[:5],
        "message": "Stages 0, 1 & 2 verified without calling Gemini."
    }

def get_fallback_jsx(message: str = "Gemini API key not configured"):
    """Returns clean fallback React JSX when API key is missing or call fails."""
    message_js = json.dumps(message).replace("<", "\\u003c")
    return f"""import React from 'react';

export default function GeneratedPage() {{
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-8 text-center font-sans">
      <div className="max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-2xl">
        <h2 className="text-xl font-bold text-amber-400 mb-2">Gemini Vision Service Alert</h2>
        <p className="text-sm text-slate-300 mb-4">{{{message_js}}}</p>
        <div className="bg-slate-950 p-3 rounded-lg text-xs font-mono text-indigo-300 text-left overflow-x-auto">
          GEMINI_API_KEY=configured
        </div>
      </div>
    </div>
  );
}}"""

def export_gemini_inputs(image_bytes: bytes, yolo_detections_json: str):
    """
    Exports YOLO detections JSON and uploaded image into files in the backend folder.
    Overwrites current files every time an image is uploaded and backend runs.
    """
    try:
        base_dir = os.path.dirname(__file__)

        with open(os.path.join(base_dir, "yolo_detections.json"), "w", encoding="utf-8") as f:
            f.write(yolo_detections_json)

        with open(os.path.join(base_dir, "uploaded_image.png"), "wb") as f:
            f.write(image_bytes)

        print("📁 Successfully exported Gemini input payload (yolo_detections.json, uploaded_image.png).")
    except Exception as e:
        print(f"⚠️ Warning: Could not export Gemini inputs: {e}")

def compress_image_for_llm(img: np.ndarray, max_dim: int = 1600) -> bytes:
    """
    Resizes massive images for the single-shot LLM prompt and encodes as JPEG 
    so the API payload is ~200KB instead of 15MB.
    """
    h, w = img.shape[:2]
    if max(h, w) > max_dim:
        scale = max_dim / float(max(h, w))
        img = cv2.resize(img, (int(w * scale), int(h * scale)), interpolation=cv2.INTER_AREA)
    success, encoded = cv2.imencode(".jpg", img, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
    if not success:
        raise ValueError("Could not encode image for LLM.")
    return encoded.tobytes()

def generate_jsx_with_gemini(img: np.ndarray, yolo_detections_json: str) -> str:
    """
    Calls Gemini 3.6 Flash using generate_content with low thinking latency
    and compressed image bytes to return React JSX quickly.
    """
    prompt = f"""
You are an expert Frontend Engineer and UI/UX Designer.
Convert the provided website screenshot into clean, production-ready, responsive React JSX using Tailwind CSS.

Here are the bounding boxes and components detected by our multi-scale vision model to guide your spatial layout:
{yolo_detections_json}

Requirements:
1. Exact Text Extraction: Transcribe all visible text accurately.
2. Clean Semantic Structure: Use semantic tags (<header>, <nav>, <main>, <section>, <footer>, <h1>, <p>, <button>, <input>).
3. Styling: Use Tailwind CSS classes matching colors, paddings, shadows, and typography.
4. Media / Icons: Use clean placeholder containers or standard Lucide/Heroicon icons.
5. Non-Interactive Links: Use href="#" on all links.
6. Output Format: Return ONLY valid React JSX code wrapped inside a single default export component. No markdown fences.
"""

    llm_image_bytes = compress_image_for_llm(img)
    export_gemini_inputs(llm_image_bytes, yolo_detections_json)

    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key or api_key.strip() in ["your_gemini_api_key_here", ""]:
        return get_fallback_jsx("Please set your GEMINI_API_KEY in backend/.env to generate live JSX code.")

    try:
        client = genai.Client(
            api_key=api_key.strip(),
            http_options=types.HttpOptions(timeout=90_000)
        )

        response = client.models.generate_content(
            model="gemini-3.6-flash",
            contents=[
                types.Part.from_bytes(data=llm_image_bytes, mime_type="image/jpeg"),
                prompt
            ],
            config=types.GenerateContentConfig(
                thinking_config=types.ThinkingConfig(thinking_level="low"),
                max_output_tokens=8192,
                temperature=0.2
            )
        )

        jsx_code = response.text or ""
        jsx_code = re.sub(r'^```(?:jsx|javascript|react|tsx)?\s*', '', jsx_code, flags=re.MULTILINE)
        jsx_code = re.sub(r'```$', '', jsx_code, flags=re.MULTILINE).strip()

        if jsx_code:
            return jsx_code
        return get_fallback_jsx("Gemini returned an empty response.")
    except Exception as e:
        return get_fallback_jsx(f"Gemini API Error: {str(e)}")

def run_inference_and_parse(
    image_bytes: bytes,
    weights_path: str = "weights/best.pt",
    use_probe: bool = True,
    use_tiling: bool = True
):
    """
    Executes pipeline through Stage 0, Stage 1, and Stage 2.
    """
    # ---- STAGE 0: Ingest & Normalize ----
    img, metadata = ingest_and_normalize(image_bytes)
    h_img, w_img = metadata["height"], metadata["width"]

    success, png_image = cv2.imencode(".png", img)
    if not success:
        raise IngestError("E_ENCODE_FAILURE", "Failed to encode normalized image.")

    if not weights_path or not os.path.exists(weights_path):
        weights_path = os.path.join(os.path.dirname(__file__), "weights", "best.pt")

    model = get_yolo_model(weights_path)

    # ---- STAGE 1: Complexity Probe ----
    stage1_probe = run_complexity_probe(img, metadata, model, use_probe=use_probe)

    # ---- STAGE 2: Tiled Multi-Scale Detection ----
    stage2_results = run_tiled_multiscale_detection(
        img_bgr=img,
        metadata=metadata,
        stage1_probe=stage1_probe,
        model=model,
        use_tiling=use_tiling
    )

    detections = stage2_results["merged_detections"]
    yolo_summary = []

    for d in detections:
        x1, y1, x2, y2 = d["bbox"]
        label = d["type"]
        conf = d["confidence"]

        ymin = round(y1 / h_img, 3)
        xmin = round(x1 / w_img, 3)
        ymax = round(y2 / h_img, 3)
        xmax = round(x2 / w_img, 3)

        yolo_summary.append({
            "box_2d": [ymin, xmin, ymax, xmax],
            "label": label,
            "confidence": conf
        })

    yolo_detections_json = json.dumps(yolo_summary, indent=2)
    generated_jsx = generate_jsx_with_gemini(img, yolo_detections_json)

    return {
        "status": "success",
        "error_code": None,
        "engine": "YOLOv8 (Multi-Scale WBF) + Gemini 3.6 Flash",
        "dimensions": {
            "width": w_img,
            "height": h_img,
            "aspect_ratio": metadata["aspect_ratio"]
        },
        "stage0_metadata": metadata,
        "stage1_probe": stage1_probe,
        "stage2_tiling": {
            "tiles_processed": stage2_results["tiles_processed"],
            "global_count": stage2_results["global_detections_count"],
            "tile_count": stage2_results["tile_detections_count"],
            "total_count": len(detections)
        },
        "detections": detections,
        "jsx": generated_jsx
    }