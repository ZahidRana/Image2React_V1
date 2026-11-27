import React, { useState, useEffect } from 'react';
import Navbar from './components/Navbar';
import ImageUploader from './components/ImageUploader';
import LivePreview from './components/LivePreview';
import CodeViewer from './components/CodeViewer';

const DEFAULT_JSX_PLACEHOLDER = `import React from 'react';

export default function GeneratedPage() {
  return (
    <div className="min-h-screen bg-white flex flex-col items-center justify-center p-8 text-center text-gray-500">
      <h2 className="text-xl font-bold text-gray-700 mb-2">No Layout Image Selected</h2>
      <p className="text-sm max-w-sm">Upload a website layout image and click "Translate Image to React JSX" to generate live React Layout code.</p>
    </div>
  );
}`;

export default function App() {
  const [backendStatus, setBackendStatus] = useState('offline');
  const [engineInfo, setEngineInfo] = useState('Checking API...');

  const [selectedImage, setSelectedImage] = useState(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const [layoutResult, setLayoutResult] = useState(null);
  const [generatedCode, setGeneratedCode] = useState(DEFAULT_JSX_PLACEHOLDER);

  const [activeTab, setActiveTab] = useState('preview');
  const [viewportMode, setViewportMode] = useState('desktop');

  const [stage0Report, setStage0Report] = useState(null);
  const [useProbe, setUseProbe] = useState(true);
  const [useTiling, setUseTiling] = useState(true);

  // Check backend FastAPI server health on mount
  useEffect(() => {
    checkBackendHealth();
  }, []);

  const checkBackendHealth = async () => {
    const endpoints = ['/api/health', 'http://127.0.0.1:8000/api/health', 'http://localhost:8000/api/health'];
    for (const url of endpoints) {
      try {
        const response = await fetch(url, { method: 'GET' });
        if (response.ok) {
          const data = await response.json();
          setBackendStatus('online');
          setEngineInfo(data.engine || 'YOLOv8 + Gemini 3.8 Flash');
          return;
        }
      } catch (err) {
        // Continue trying fallback URLs
      }
    }
    setBackendStatus('offline');
    setEngineInfo('YOLOv8 + Gemini 3.8 Flash');
  };

  const handleVerifyStage0 = async (fileObj, probeFlag = useProbe, tilingFlag = useTiling) => {
    const targetFile = fileObj || (selectedImage && selectedImage.file);
    if (!targetFile) return;

    const formData = new FormData();
    formData.append('file', targetFile);

    try {
      const res = await fetch(`http://localhost:8000/api/stage0-verify?use_probe=${probeFlag}&use_tiling=${tilingFlag}`, {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      setStage0Report(data);
    } catch (err) {
      setStage0Report({ status: 'failed', detail: String(err) });
    }
  };

  const handleImageSelect = (imageData) => {
    setSelectedImage(imageData);
    setLayoutResult(null);
    setGeneratedCode(DEFAULT_JSX_PLACEHOLDER);
    setStage0Report(null);
    // Instantly verify Stage 0 upon selection
    if (imageData && imageData.file) {
      handleVerifyStage0(imageData.file);
    }
  };

  const handleClear = () => {
    setSelectedImage(null);
    setLayoutResult(null);
    setGeneratedCode(DEFAULT_JSX_PLACEHOLDER);
    setStage0Report(null); // Clear verification report on reset
  };

  // Run model inference via backend API with multi-endpoint fallback
  const handleTranslate = async () => {
    if (!selectedImage || !selectedImage.file) return;

    setIsProcessing(true);
    const endpoints = [
      `/api/translate?use_probe=${useProbe}&use_tiling=${useTiling}`,
      `http://127.0.0.1:8000/api/translate?use_probe=${useProbe}&use_tiling=${useTiling}`,
      `http://localhost:8000/api/translate?use_probe=${useProbe}&use_tiling=${useTiling}`
    ];
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 180000);
    let lastError = null;

    try {
      for (const url of endpoints) {
        try {
          const formData = new FormData();
          formData.append('file', selectedImage.file);

          const response = await fetch(url, {
            method: 'POST',
            body: formData,
            signal: controller.signal,
          });

          const data = await response.json().catch(() => ({}));
          if (response.ok) {
            setLayoutResult(data);
            if (data.jsx) {
              setGeneratedCode(data.jsx);
            }
            setBackendStatus('online');
            return;
          }

          const errorCode = data.error_code ? `${data.error_code}: ` : '';
          alert(`${errorCode}${data.detail || 'Error processing image translation.'}`);
          return;
        } catch (err) {
          if (controller.signal.aborted) {
            lastError = new Error('Image translation timed out after 3 minutes. Try a smaller image or try again.');
            break;
          }
          lastError = err;
        }
      }

      alert(lastError?.message || 'Unable to connect to backend server. Make sure main.py is running on port 8000.');
    } finally {
      clearTimeout(timeoutId);
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-slate-950 text-slate-100 overflow-hidden">
      {/* Top Navbar Header */}
      <Navbar
        backendStatus={backendStatus}
        engineInfo={engineInfo}
        viewportMode={viewportMode}
        setViewportMode={setViewportMode}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
      />

      {/* Main Workspace Split View */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-4 p-4 overflow-hidden">
        {/* Left Column: Image Uploader & Vision Panel */}
        <div className="lg:col-span-5 flex flex-col h-full overflow-y-auto">
          <ImageUploader
            selectedImage={selectedImage}
            onImageSelect={handleImageSelect}
            onClear={handleClear}
            onTranslate={handleTranslate}
            isProcessing={isProcessing}
            layoutTree={layoutResult}
            rawDetectionsCount={layoutResult?.detections?.length || layoutResult?.raw_detections_count}
            engineName={layoutResult?.engine || engineInfo}
          />

          {/* --- STAGE 0, 1 & 2 VERIFICATION BADGE --- */}
          {stage0Report && (
            <div className="mt-4 p-4 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono shadow-lg space-y-3">
              <div className="flex items-center justify-between pb-2 border-b border-slate-800">
                <span className="font-bold flex items-center gap-1.5 text-emerald-400">
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse"></span>
                  Stages 0, 1 & 2 Active
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold">
                  {stage0Report.stage0_metadata?.detected_format || 'UNKNOWN'}
                </span>
              </div>

              {stage0Report.status === 'failed' ? (
                <div className="text-rose-400">{stage0Report.detail}</div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 text-slate-300">
                    <div>
                      <span className="text-slate-500">Dimensions: </span>
                      {stage0Report.stage0_metadata?.width} × {stage0Report.stage0_metadata?.height}px
                    </div>
                    <div>
                      <span className="text-slate-500">Tall Page: </span>
                      <span className={stage0Report.stage0_metadata?.is_tall_page ? "text-amber-400 font-bold" : "text-slate-400"}>
                        {stage0Report.stage0_metadata?.is_tall_page ? "YES" : "NO"}
                      </span>
                    </div>
                  </div>

                  {/* Stage 1 Probe */}
                  {stage0Report.stage1_probe && (
                    <div className="pt-2 border-t border-slate-800/80">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-amber-300 font-semibold">Stage 1: Probe</span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextProbe = !useProbe;
                            setUseProbe(nextProbe);
                            handleVerifyStage0(null, nextProbe, useTiling);
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold transition ${
                            useProbe ? "bg-amber-500/20 text-amber-300 border border-amber-500/40" : "bg-slate-800 text-slate-400 border border-slate-700"
                          }`}
                        >
                          {useProbe ? "PROBE: ON" : "PROBE: OFF"}
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-slate-300">
                        <div><span className="text-slate-500">Density: </span>{stage0Report.stage1_probe.density_per_mp ?? 'N/A'}/MP</div>
                        <div><span className="text-slate-500">Tier: </span><span className="uppercase text-amber-400 font-bold">{stage0Report.stage1_probe.density_level}</span></div>
                      </div>
                    </div>
                  )}

                  {/* Stage 2 Tiled Multi-Scale Detection */}
                  {stage0Report.stage2_detection && (
                    <div className="pt-2 border-t border-slate-800/80">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-indigo-300 font-semibold">Stage 2: Multi-Scale WBF</span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextTiling = !useTiling;
                            setUseTiling(nextTiling);
                            handleVerifyStage0(null, useProbe, nextTiling);
                          }}
                          className={`px-2 py-0.5 rounded text-[10px] font-bold transition ${
                            useTiling ? "bg-indigo-500/20 text-indigo-300 border border-indigo-500/40" : "bg-slate-800 text-slate-400 border border-slate-700"
                          }`}
                        >
                          {useTiling ? "TILING: ON" : "TILING: OFF"}
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-slate-300">
                        <div><span className="text-slate-500">Tiles Cut: </span>{stage0Report.stage2_detection.tiles_processed}</div>
                        <div><span className="text-slate-500">Global Dets: </span>{stage0Report.stage2_detection.global_detections_count}</div>
                        <div><span className="text-slate-500">Tile Dets: </span>{stage0Report.stage2_detection.tile_detections_count}</div>
                        <div><span className="text-slate-500">WBF Merged: </span><span className="text-emerald-400 font-bold">{stage0Report.stage2_detection.total_merged_count}</span></div>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Dynamic Workspace (Interactive Live Canvas OR Code Viewer) */}
        <div className="lg:col-span-7 flex flex-col h-full overflow-hidden">
          {activeTab === 'preview' ? (
            <LivePreview
              jsxCode={generatedCode}
              viewportMode={viewportMode}
            />
          ) : (
            <CodeViewer
              generatedCode={generatedCode}
              onCodeChange={setGeneratedCode}
              rawJsonTree={layoutResult?.detections || layoutResult}
            />
          )}
        </div>
      </main>
    </div>
  );
}
