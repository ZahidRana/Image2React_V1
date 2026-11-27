import React from 'react';
import { 
  Sparkles, 
  Cpu, 
  Monitor, 
  Tablet, 
  Smartphone, 
  CheckCircle2, 
  Code2,
  Layers
} from 'lucide-react';

export default function Navbar({ 
  backendStatus, 
  engineInfo, 
  viewportMode, 
  setViewportMode, 
  activeTab, 
  setActiveTab 
}) {
  return (
    <header className="sticky top-0 z-50 w-full bg-slate-900/90 backdrop-blur-md border-b border-slate-800/80 px-4 lg:px-6 py-3 flex items-center justify-between shadow-lg">
      {/* Left Brand Identity */}
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-blue-600 via-indigo-500 to-purple-500 flex items-center justify-center text-white shadow-lg shadow-blue-500/25 ring-1 ring-white/20">
          <Sparkles className="w-5 h-5 animate-pulse" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-extrabold text-white text-base lg:text-lg tracking-tight">
              Image2React
            </h1>
          </div>
          <p className="text-xs text-slate-400 font-medium hidden sm:block">
            Image-to-React Translation Engine (YOLOv8 + Gemini 3.8 Flash)
          </p>
        </div>
      </div>

      {/* Center Viewport Selector & Tab Switcher */}
      <div className="flex items-center gap-4">
        {/* Workspace Tab Buttons */}
        <div className="bg-slate-950/80 p-1 rounded-xl border border-slate-800 flex items-center gap-1">
          <button
            onClick={() => setActiveTab('preview')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'preview'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            <Layers className="w-3.5 h-3.5" />
            <span>Interactive Canvas</span>
          </button>
          <button
            onClick={() => setActiveTab('code')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeTab === 'code'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>JSX Code Editor</span>
          </button>
        </div>

        {/* Viewport Resizer Buttons (Only visible on preview tab) */}
        {activeTab === 'preview' && (
          <div className="hidden md:flex items-center gap-1 bg-slate-950/60 p-1 rounded-lg border border-slate-800/80">
            <button
              onClick={() => setViewportMode('desktop')}
              title="Desktop View (100%)"
              className={`p-1.5 rounded-md transition-colors ${
                viewportMode === 'desktop' ? 'bg-blue-600/30 text-blue-400 border border-blue-500/40' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Monitor className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewportMode('tablet')}
              title="Tablet View (768px)"
              className={`p-1.5 rounded-md transition-colors ${
                viewportMode === 'tablet' ? 'bg-blue-600/30 text-blue-400 border border-blue-500/40' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Tablet className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewportMode('mobile')}
              title="Mobile View (375px)"
              className={`p-1.5 rounded-md transition-colors ${
                viewportMode === 'mobile' ? 'bg-blue-600/30 text-blue-400 border border-blue-500/40' : 'text-slate-400 hover:text-white'
              }`}
            >
              <Smartphone className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Right Engine Status Badge */}
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium bg-slate-800/90 text-slate-200 border border-slate-700/80 shadow-sm">
          <Cpu className="w-3.5 h-3.5 text-blue-400" />
          <span>{backendStatus === 'online' ? (engineInfo || 'YOLOv8 + Gemini 3.8 Flash') : 'AI Vision Engine'}</span>
        </div>
      </div>
    </header>
  );
}
