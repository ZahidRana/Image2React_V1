# backend/stage0_ingest.py
import io
from PIL import Image, ImageOps
import numpy as np
from typing import Tuple, Dict, Any

class IngestError(Exception):
    def __init__(self, error_code: str, message: str):
        self.error_code = error_code
        self.message = message
        super().__init__(self.message)

def ingest_and_normalize(image_bytes: bytes) -> Tuple[np.ndarray, Dict[str, Any]]:
    """
    Stage 0: Ingest and normalize
    - Verifies real image type from byte signatures
    - Applies EXIF orientation
    - Flattens alpha/transparency onto white background into standard 3-channel RGB
    - Computes dimensions and flags tall screenshots for Stage 2 tiling
    """
    if not image_bytes or len(image_bytes) == 0:
        raise IngestError("E_EMPTY_PAYLOAD", "Uploaded image payload is empty.")

    # 1. Byte inspection and format identification
    try:
        pil_img = Image.open(io.BytesIO(image_bytes))
        detected_format = pil_img.format  # e.g., 'PNG', 'JPEG', 'WEBP'
    except Exception:
        raise IngestError("E_INVALID_IMAGE_BYTES", "File bytes could not be decoded as a valid image.")

    valid_formats = ["PNG", "JPEG", "JPG", "WEBP", "BMP"]
    if not detected_format or detected_format.upper() not in valid_formats:
        raise IngestError("E_UNSUPPORTED_FORMAT", f"Unsupported image format: {detected_format}. Expected PNG, JPEG, or WEBP.")

    # 2. Correct EXIF orientation (e.g. mobile screenshots uploaded sideways)
    try:
        pil_img = ImageOps.exif_transpose(pil_img)
    except Exception:
        pass

    # 3. Transparency flattening onto white background and conversion to 3-channel RGB
    if pil_img.mode in ("RGBA", "LA") or (pil_img.mode == "P" and "transparency" in pil_img.info):
        pil_img = pil_img.convert("RGBA")
        background = Image.new("RGBA", pil_img.size, (255, 255, 255, 255))
        alpha_composite = Image.alpha_composite(background, pil_img)
        rgb_img = alpha_composite.convert("RGB")
    else:
        rgb_img = pil_img.convert("RGB")

    w, h = rgb_img.size
    aspect_ratio = round(w / h, 4) if h > 0 else 1.0

    # 4. Aspect ratio & tall page analysis (Flagging for Stage 2 tiling)
    # A standard desktop screen is ~16:9 (ratio 1.77). Long pages usually have ratio < 0.6 or height > 1600px.
    is_tall_page = (h > 1600) or (aspect_ratio < 0.7)

    metadata = {
        "detected_format": detected_format.upper(),
        "width": w,
        "height": h,
        "aspect_ratio": aspect_ratio,
        "is_tall_page": is_tall_page,
        "requires_tiling": is_tall_page or (h > 1024 or w > 1024)
    }

    # Convert to OpenCV standard BGR numpy array for downstream detectors (YOLO / OpenCV)
    np_rgb = np.array(rgb_img)
    cv2_bgr = np_rgb[:, :, ::-1].copy()

    return cv2_bgr, metadata