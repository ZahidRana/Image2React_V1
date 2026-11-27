# Image2React_V1

Image2React converts website layout screenshots into editable React JSX. Upload an image, inspect the detected elements, and review the generated component in a live preview or code editor.

## What it does

- Accepts PNG, JPEG, WebP, and BMP layout images.
- Normalizes image orientation and transparency before analysis.
- Detects buttons, fields, text, and images with the included YOLOv8 model.
- Analyzes component density and can run tiled, multi-scale detection for larger or denser layouts.
- Combines overlapping detections using Weighted Boxes Fusion (WBF).
- Uses the Gemini API to generate React JSX styled with Tailwind CSS.
- Shows the generated layout in a live preview, with desktop, tablet, and mobile viewport options.
- Displays detection bounding boxes over the uploaded image.
- Lets you edit and copy JSX, inspect the detection JSON, and download the JSX as a file.
- Provides a verification endpoint for the image-ingest, complexity-probe, and detection stages without calling Gemini.

## How the pipeline works

1. **Image ingest:** Validates and normalizes the uploaded image, applies EXIF orientation, handles transparency, and records dimensions.
2. **Complexity probe:** Runs an optional low-resolution detection pass to estimate component density and guide tiling.
3. **Detection:** Runs a global pass and, when needed, overlapping tile passes. Weighted Boxes Fusion merges the results.
4. **JSX generation:** Sends the image and detection summary to Gemini and returns generated React JSX.
5. **Preview and editing:** Displays the result in the browser preview and editable JSX/JSON panels.

## Technology

- **Frontend:** React 18, Vite, Tailwind CSS
- **Backend:** Python, FastAPI, OpenCV, Pillow, Ultralytics YOLO
- **Layout generation:** Google Gemini API (`gemini-3.6-flash`, as configured in the backend)
- **Model:** `backend/weights/best.pt`

## Requirements

- Python with `pip`
- Node.js with `npm`
- A Gemini API key for AI-generated JSX

The YOLO model file at `backend/weights/best.pt` is required for image analysis and is included in the repository.

## Run locally

### 1. Set up the Python environment

From the project root:

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install -r backend/requirements.txt
python -m pip install ensemble-boxes
```

On macOS or Linux, activate the environment with:

```sh
source .venv/bin/activate
```

`ensemble-boxes` is installed separately because the backend imports it for detection fusion but it is not currently listed in `backend/requirements.txt`.

### 2. Configure the Gemini API key

Create `backend/.env` and add your key:

```dotenv
GEMINI_API_KEY=your_gemini_api_key_here
```

Replace the placeholder with your own key. Do not commit this file. If the key is not configured, the backend can return a fallback component instead of Gemini-generated JSX.

### 3. Install JavaScript dependencies and start the app

From the project root:

```sh
npm install
npm run dev
```

The development command starts the FastAPI backend on `http://localhost:8000` and the Vite frontend on `http://localhost:3000`. The frontend starts after the backend health endpoint responds.

You can also start the services separately:

```sh
npm run dev:backend
npm run dev:frontend
```

Run each command in a separate terminal. Keep the Python virtual environment activated in the backend terminal.

## API

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Reports backend status, model availability, and Gemini configuration status. |
| `POST` | `/api/stage0-verify` | Runs image ingest, optional complexity probing, and detection without calling Gemini. |
| `POST` | `/api/translate` | Runs the full pipeline and returns detections and generated JSX. |
| `POST` | `/api/predict` | Alias for the full translation endpoint. |

Image endpoints accept a multipart form upload using the field name `file`. The verification and translation endpoints accept `use_probe` and `use_tiling` query parameters, both enabled by default.

The translation response includes image dimensions, stage results, detections, and a `jsx` string. The backend also exposes `/`, `/health`, `/predict`, and `/translate` as health or translation aliases.

## Project structure

```text
App/
├── backend/
│   ├── weights/best.pt       # YOLOv8 model
│   ├── main.py               # FastAPI application and endpoints
│   ├── ingest.py             # Image validation and normalization
│   ├── probe.py              # Optional complexity probe
│   ├── tiling.py             # Tiled detection and box fusion
│   ├── parser.py              # Detection pipeline and JSX generation
│   └── requirements.txt
├── frontend/
│   └── src/
│       ├── App.jsx
│       └── components/        # Upload, preview, navigation, and code panels
├── package.json               # Root development scripts
└── README.md
```

## Generated files and credentials

The backend writes `backend/uploaded_image.png` and `backend/yolo_detections.json` while processing an image; these are overwritten by subsequent requests and are excluded from Git. Local environment files are also excluded. Keep API keys out of source control.
