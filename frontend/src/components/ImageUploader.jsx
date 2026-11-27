import React, { useState, useRef } from 'react';
import {
  UploadCloud,
  Trash2,
  Sparkles,
  Eye,
  RefreshCw
} from 'lucide-react';

export default function ImageUploader({
  selectedImage,
  onImageSelect,
  onClear,
  onTranslate,
  isProcessing,
  layoutTree,
  rawDetectionsCount,
  engineName
}) {
  const [isDragging, setIsDragging] = useState(false);
  const [showOverlay, setShowOverlay] = useState(true);
  const [imageDimensions, setImageDimensions] = useState({ width: 1000, height: 700 });
  const fileInputRef = useRef(null);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      processFile(e.target.files[0]);
    }
  };

  const processFile = (file) => {
    const reader = new FileReader();
    reader.onload = (event) => {
      onImageSelect({
        file: file,
        previewUrl: event.target.result,
        name: file.name,
        size: (file.size / 1024).toFixed(1) + ' KB'
      });
    };
    reader.readAsDataURL(file);
  };

  const handleImageLoad = (e) => {
    if (e.target.naturalWidth && e.target.naturalHeight) {
      setImageDimensions({
        width: e.target.naturalWidth,
        height: e.target.naturalHeight
      });
    }
  };

  // Helper to draw bounding boxes over preview
  const renderBoundingBoxOverlay = () => {
    if (!layoutTree) return null;

    const flattenNodes = (nodeList) => {
      let list = [];
      if (!Array.isArray(nodeList)) return list;
      nodeList.forEach(node => {
        if (node.bbox) list.push(node);
        if (node.children && node.children.length > 0) {
          list = list.concat(flattenNodes(node.children));
        }
      });
      return list;
    };

    let targetNodes = [];
    if (Array.isArray(layoutTree)) targetNodes = layoutTree;
    else if (Array.isArray(layoutTree.detections)) targetNodes = layoutTree.detections;
    else if (Array.isArray(layoutTree.layout)) targetNodes = layoutTree.layout;
    else if (Array.isArray(layoutTree.tree)) targetNodes = layoutTree.tree;
    else if (layoutTree.tree && layoutTree.tree.children) targetNodes = layoutTree.tree.children;
    else if (layoutTree.children) targetNodes = layoutTree.children;

    const allNodes = flattenNodes(targetNodes);
    if (allNodes.length === 0) return null;

    const canvasWidth = layoutTree.dimensions?.width || imageDimensions.width || 1000;
    const canvasHeight = layoutTree.dimensions?.height || imageDimensions.height || 700;

    const scaleFactor = Math.max(canvasWidth / 1000, 0.8);
    const strokeWidth = Math.max(Math.round(2 * scaleFactor), 2);
    const fontSize = Math.max(Math.round(11 * scaleFactor), 10);
    const labelHeight = Math.max(Math.round(20 * scaleFactor), 18);

    return (
      <svg
        className="absolute inset-0 w-full h-full pointer-events-none z-20"
        viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
        preserveAspectRatio="none"
      >
        {allNodes.map((node, i) => {
          const [x1, y1, x2, y2] = node.bbox || [0, 0, 0, 0];
          const w = Math.max(x2 - x1, 10);
          const h = Math.max(y2 - y1, 10);

          const typeColors = {
            button: '#2563eb',
            field: '#0284c7',
            input: '#0284c7',
            heading: '#e11d48',
            text: '#9333ea',
            paragraph: '#9333ea',
            card: '#16a34a',
            navbar: '#d97706',
            image: '#db2777',
            section: '#64748b',
            container: '#64748b'
          };
          const nodeType = (node.type || node.cls_name || 'NODE').toLowerCase();
          const color = typeColors[nodeType] || '#3b82f6';
          const labelText = nodeType.toUpperCase();
          const labelWidth = Math.max(labelText.length * (fontSize * 0.65) + 12, 45 * scaleFactor);

          return (
            <g key={i}>
              <rect
                x={x1}
                y={y1}
                width={w}
                height={h}
                fill={`${color}25`}
                stroke={color}
                strokeWidth={strokeWidth}
                strokeDasharray={nodeType === 'section' ? '4 4' : 'none'}
                rx={4 * scaleFactor}
              />
              <rect
                x={x1}
                y={Math.max(0, y1 - labelHeight)}
                width={Math.min(w, labelWidth)}
                height={labelHeight}
                fill={color}
                rx={3 * scaleFactor}
              />
              <text
                x={x1 + 4 * scaleFactor}
                y={Math.max(fontSize, y1 - labelHeight / 4)}
                fill="#ffffff"
                fontSize={fontSize}
                fontWeight="bold"
                fontFamily="sans-serif"
              >
                {labelText}
              </text>
            </g>
          );
        })}
      </svg>
    );
  };

  return (
    <div className="flex flex-col h-full bg-slate-900/60 rounded-2xl border border-slate-800/80 p-4 lg:p-5 gap-4 shadow-xl">
      {/* Panel Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <UploadCloud className="w-5 h-5 text-blue-400" />
          <h2 className="font-bold text-white text-base">Layout Image & AI Vision</h2>
        </div>

        {selectedImage && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowOverlay(!showOverlay)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${showOverlay
                ? 'bg-blue-600/20 text-blue-300 border-blue-500/40'
                : 'bg-slate-800 text-slate-400 border-slate-700'
                }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span>BBox Overlay</span>
            </button>
            <button
              onClick={onClear}
              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              title="Clear Image"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Main Upload Dropzone / Image Display */}
      <div className="flex-1 flex flex-col min-h-[360px]">
        {!selectedImage ? (
          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`flex-1 flex flex-col items-center justify-center border-2 border-dashed rounded-xl p-8 cursor-pointer transition-all duration-200 group ${isDragging
              ? 'border-blue-500 bg-blue-500/10 scale-[0.99]'
              : 'border-slate-700/80 hover:border-blue-500/60 bg-slate-950/40 hover:bg-slate-900/60'
              }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
            <div className="w-16 h-16 rounded-2xl bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-400 group-hover:scale-110 group-hover:bg-blue-500/20 transition-all mb-4">
              <UploadCloud className="w-8 h-8" />
            </div>
            <h3 className="font-semibold text-white text-base lg:text-lg mb-1">
              Drag & Drop Website Layout Image
            </h3>
            <p className="text-xs text-slate-400 text-center max-w-xs mb-6 leading-relaxed">
              Upload any PNG, JPG or WebP website layout image. YOLOv8 + Gemini will extract spatial layouts and generate React JSX code.
            </p>
            <span className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-blue-600/20 transition-all">
              Browse Image File
            </span>
          </div>
        ) : (
          <div className="relative flex-1 bg-slate-950 rounded-xl border border-slate-800 overflow-hidden flex items-center justify-center p-2 group min-h-[360px]">
            <div className="relative inline-block max-w-full max-h-[520px]">
              <img
                src={selectedImage.previewUrl}
                onLoad={handleImageLoad}
                alt="Layout Image Preview"
                className="max-h-[520px] max-w-full w-auto h-auto block rounded-lg object-contain"
              />
              {showOverlay && renderBoundingBoxOverlay()}
            </div>

            <div className="absolute bottom-2 left-2 right-2 bg-slate-900/90 backdrop-blur border border-slate-800 px-3 py-2 rounded-lg flex items-center justify-between text-xs text-slate-300 z-30 pointer-events-none">
              <span className="truncate max-w-[200px] font-mono text-blue-300">{selectedImage.name}</span>
              <span className="text-slate-400">{selectedImage.size}</span>
            </div>
          </div>
        )}
      </div>

      {/* Action Translate Button */}
      <button
        disabled={!selectedImage || isProcessing}
        onClick={onTranslate}
        className={`w-full py-3.5 px-4 rounded-xl font-bold text-sm flex items-center justify-center gap-2 shadow-lg transition-all ${!selectedImage || isProcessing
          ? 'bg-slate-800 text-slate-500 cursor-not-allowed border border-slate-700/50'
          : 'bg-gradient-to-r from-blue-600 via-blue-500 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white shadow-blue-600/30 hover:scale-[1.01] active:scale-[0.99]'
          }`}
      >
        {isProcessing ? (
          <>
            <RefreshCw className="w-4 h-4 animate-spin text-white" />
            <span>Running YOLOv8 + Gemini Vision Pipeline...</span>
          </>
        ) : (
          <>
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>Translate Image to React JSX</span>
          </>
        )}
      </button>
    </div>
  );
}
