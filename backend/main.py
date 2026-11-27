from fastapi import FastAPI, UploadFile, File, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.concurrency import run_in_threadpool
import uvicorn
import os
from dotenv import load_dotenv
from ingest import IngestError
from parser import run_inference_and_parse, verify_stage0

ENV_PATH = os.path.join(os.path.dirname(__file__), ".env")
load_dotenv(dotenv_path=ENV_PATH)

app = FastAPI(title="Image2React Backend API", version="3.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

WEIGHTS_PATH = os.path.join(os.path.dirname(__file__), "weights", "best.pt")

@app.get("/")
@app.get("/health")
@app.get("/api/health")
def read_root():
    gemini_key_set = bool(os.getenv("GEMINI_API_KEY") and os.getenv("GEMINI_API_KEY") != "your_gemini_api_key_here")
    return {
        "status": "online",
        "yolo_loaded": os.path.exists(WEIGHTS_PATH),
        "gemini_configured": gemini_key_set,
        "engine": "YOLOv8 + Gemini 3.6 Flash",
        "classes": ["button", "field", "text", "image"]
    }

# Fast Stages 0, 1 & 2 Verification Endpoint
@app.post("/api/stage0-verify")
async def verify_stage0_endpoint(
    file: UploadFile = File(...),
    use_probe: bool = Query(True, description="Enable or disable Stage 1 Complexity Probe"),
    use_tiling: bool = Query(True, description="Enable or disable Stage 2 Tiled Detection")
):
    try:
        contents = await file.read()
        result = await run_in_threadpool(
            verify_stage0,
            contents,
            weights_path=WEIGHTS_PATH,
            use_probe=use_probe,
            use_tiling=use_tiling
        )
        return result
    except IngestError as ie:
        return JSONResponse(
            status_code=400,
            content={
                "status": "failed",
                "error_code": ie.error_code,
                "detail": ie.message
            }
        )
    except Exception as e:
        return JSONResponse(
            status_code=500,
            content={
                "status": "failed",
                "error_code": "E_INTERNAL_ERROR",
                "detail": str(e)
            }
        )

@app.post("/predict")
@app.post("/api/predict")
@app.post("/translate")
@app.post("/api/translate")
async def predict_layout(
    file: UploadFile = File(...),
    use_probe: bool = Query(True, description="Enable or disable Stage 1 Complexity Probe"),
    use_tiling: bool = Query(True, description="Enable or disable Stage 2 Tiled Detection")
):
    try:
        contents = await file.read()
        result = await run_in_threadpool(
            run_inference_and_parse,
            contents,
            weights_path=WEIGHTS_PATH,
            use_probe=use_probe,
            use_tiling=use_tiling
        )
        return result
    except IngestError as ie:
        return JSONResponse(
            status_code=400,
            content={
                "status": "failed",
                "error_code": ie.error_code,
                "detail": ie.message
            }
        )
    except Exception as e:
        return JSONResponse(
            status_code=500,
            content={
                "status": "failed",
                "error_code": "E_INTERNAL_ERROR",
                "detail": str(e)
            }
        )

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)