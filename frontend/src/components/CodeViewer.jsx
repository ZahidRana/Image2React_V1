import React, { useState } from 'react';
import { 
  Code2, 
  Copy, 
  Check, 
  Download, 
  FileJson, 
  Sparkles,
  Terminal
} from 'lucide-react';

export default function CodeViewer({ generatedCode, onCodeChange, rawJsonTree }) {
  const [activeCodeTab, setActiveCodeTab] = useState('jsx');
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const textToCopy = activeCodeTab === 'jsx' 
      ? generatedCode 
      : JSON.stringify(rawJsonTree, null, 2);
    
    navigator.clipboard.writeText(textToCopy);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadJSX = () => {
    const blob = new Blob([generatedCode], { type: 'text/jsx;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'Image2ReactComponent.jsx');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const { selectionStart, selectionEnd, value } = e.target;
      const newValue = value.substring(0, selectionStart) + '  ' + value.substring(selectionEnd);
      if (onCodeChange) {
        onCodeChange(newValue);
      }
      setTimeout(() => {
        e.target.selectionStart = e.target.selectionEnd = selectionStart + 2;
      }, 0);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 rounded-2xl border border-slate-800/80 overflow-hidden shadow-2xl">
      {/* Code Editor Header */}
      <div className="bg-slate-900/90 border-b border-slate-800 px-4 py-2.5 flex items-center justify-between">
        {/* Tab Buttons */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveCodeTab('jsx')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeCodeTab === 'jsx'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <Code2 className="w-3.5 h-3.5" />
            <span>React JSX Output</span>
          </button>
          <button
            onClick={() => setActiveCodeTab('json')}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
              activeCodeTab === 'json'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/30'
                : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
            }`}
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>Layout Tree JSON</span>
          </button>
        </div>

        {/* Action Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleCopy}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold border border-slate-700/80 transition-all active:scale-95"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-400" />
                <span>Copy Code</span>
              </>
            )}
          </button>

          <button
            onClick={handleDownloadJSX}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white rounded-lg text-xs font-semibold shadow-md shadow-indigo-600/20 transition-all active:scale-95"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download .jsx</span>
          </button>
        </div>
      </div>

      {/* Code Textarea / Viewer */}
      <div className="flex-1 overflow-hidden bg-slate-950 p-2 font-mono text-xs text-slate-200 leading-relaxed relative flex flex-col">
        {activeCodeTab === 'jsx' ? (
          <textarea
            value={generatedCode}
            onChange={(e) => onCodeChange && onCodeChange(e.target.value)}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            className="w-full h-full bg-slate-950 text-slate-100 font-mono text-xs p-3 focus:outline-none focus:ring-1 focus:ring-indigo-500/50 resize-none tab-4 leading-relaxed selection:bg-indigo-500 selection:text-white rounded-lg border border-transparent focus:border-indigo-500/30 overflow-auto"
            placeholder="Generated React JSX code will appear here. You can edit this code directly..."
          />
        ) : (
          <div className="w-full h-full overflow-auto p-3">
            <pre className="whitespace-pre text-indigo-300 select-text">
              <code>{JSON.stringify(rawJsonTree, null, 2)}</code>
            </pre>
          </div>
        )}
      </div>

      {/* Status Bar Footer */}
      <div className="bg-slate-900/90 border-t border-slate-800 px-4 py-2 flex items-center justify-between text-[11px] text-slate-400 font-mono">
        <div className="flex items-center gap-2">
          <Terminal className="w-3.5 h-3.5 text-indigo-400" />
          <span>{activeCodeTab === 'jsx' ? 'Editable React JSX' : 'Tailwind CSS v3 Ready'}</span>
        </div>
        <span className="text-slate-500">Image2React Code Engine</span>
      </div>
    </div>
  );
}
