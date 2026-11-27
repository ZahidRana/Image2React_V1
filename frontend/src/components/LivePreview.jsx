import React, { useMemo } from 'react';

export default function LivePreview({ jsxCode, viewportMode = 'desktop' }) {
  const viewportClass = 
    viewportMode === 'mobile' ? 'max-w-[375px] h-[667px] mx-auto border-x border-slate-700 shadow-2xl my-4 rounded-2xl overflow-hidden' :
    viewportMode === 'tablet' ? 'max-w-[768px] h-[900px] mx-auto border-x border-slate-700 shadow-2xl my-4 rounded-2xl overflow-hidden' :
    'w-full h-full min-h-[600px] rounded-xl overflow-hidden';

  const srcDocHtml = useMemo(() => {
    if (!jsxCode || !jsxCode.trim()) {
      return `<!DOCTYPE html>
<html>
<head>
  <script src="https://cdn.tailwindcss.com"></script>
</head>
<body class="bg-slate-950 text-slate-400 flex items-center justify-center min-h-screen p-8 text-center font-sans">
  <div>
    <p class="text-sm font-medium">Upload a website layout image and click translate to render layout live preview.</p>
  </div>
</body>
</html>`;
    }

    let raw = jsxCode.trim();

    // 1. Strip markdown fences if present
    raw = raw.replace(/```(?:jsx|javascript|react)?/gi, '').replace(/```/g, '').trim();

    // 2. Remove ES module import statements (e.g. import React from 'react'; import { Sparkles } from 'lucide-react';)
    let cleanedCode = raw.replace(/^\s*import\s+[\s\S]*?from\s+['"][^'"]+['"];?/gm, '');

    // 3. Extract component name & transform export default
    let mainComp = 'App';

    if (/export\s+default\s+function\s+([A-Za-z0-9_]+)/.test(cleanedCode)) {
      const match = cleanedCode.match(/export\s+default\s+function\s+([A-Za-z0-9_]+)/);
      mainComp = match[1];
      cleanedCode = cleanedCode.replace(/export\s+default\s+function\s+([A-Za-z0-9_]+)/, 'function $1');
    } else if (/export\s+default\s+(?:const|class)\s+([A-Za-z0-9_]+)/.test(cleanedCode)) {
      const match = cleanedCode.match(/export\s+default\s+(?:const|class)\s+([A-Za-z0-9_]+)/);
      mainComp = match[1];
      cleanedCode = cleanedCode.replace(/export\s+default\s+/, '');
    } else if (/export\s+default\s+([A-Za-z0-9_]+)\s*;?/.test(cleanedCode)) {
      const match = cleanedCode.match(/export\s+default\s+([A-Za-z0-9_]+)\s*;?/);
      mainComp = match[1];
      cleanedCode = cleanedCode.replace(/export\s+default\s+([A-Za-z0-9_]+)\s*;?/, '');
    } else if (/export\s+default\s+/.test(cleanedCode)) {
      cleanedCode = cleanedCode.replace(/export\s+default\s+/, 'const App = ');
      mainComp = 'App';
    } else if (/function\s+([A-Z][A-Za-z0-9_]*)/.test(cleanedCode)) {
      const match = cleanedCode.match(/function\s+([A-Z][A-Za-z0-9_]*)/);
      mainComp = match[1];
    } else if (/const\s+([A-Z][A-Za-z0-9_]*)\s*=/.test(cleanedCode)) {
      const match = cleanedCode.match(/const\s+([A-Z][A-Za-z0-9_]*)\s*=/);
      mainComp = match[1];
    }

    // 4. Dynamically detect all capitalized component/icon identifiers and declare auto-fallbacks
    const capIdentifiers = Array.from(new Set(cleanedCode.match(/\b[A-Z][A-Za-z0-9_]*\b/g) || []));
    const reserved = new Set([
      'React', 'ReactDOM', 'ErrorBoundary', 'TargetComp', 'App', 'GeneratedPage',
      'String', 'Number', 'Boolean', 'Array', 'Object', 'Function', 'Date', 'RegExp', 'Error', 'Math', 'JSON', 'Symbol', 'Map', 'Set'
    ]);

    const autoDeclarations = capIdentifiers
      .filter(id => !reserved.has(id) && id !== mainComp)
      .map(id => `if (typeof ${id} === 'undefined') { var ${id} = IconProxy.${id}; }`)
      .join('\n    ');

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <script src="https://cdn.tailwindcss.com"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/react/18.2.0/umd/react.production.min.js"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/react-dom/18.2.0/umd/react-dom.production.min.js"></script>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/babel-standalone/7.23.5/babel.min.js"></script>
  <style>
    body { margin: 0; padding: 0; background-color: #ffffff; color: #0f172a; font-family: ui-sans-serif, system-ui, sans-serif; }
    ::-webkit-scrollbar { width: 6px; height: 6px; }
    ::-webkit-scrollbar-thumb { background: rgba(148, 163, 184, 0.4); border-radius: 9999px; }
  </style>
</head>
<body>
  <div id="app"></div>
  <script type="text/babel">
    // Expose React Hooks globally
    const { useState, useEffect, useRef, useMemo, useCallback, useLayoutEffect } = React;

    // Intercept clicks on links and buttons to prevent external navigation or page reloads
    document.addEventListener('click', (e) => {
      const clickable = e.target.closest('a, button, input[type="submit"], input[type="button"]');
      if (clickable) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);

    document.addEventListener('submit', (e) => {
      e.preventDefault();
      e.stopPropagation();
    }, true);

    // Universal Fallback SVG Icon Creator
    const createSvgIcon = (iconName) => (props = {}) => {
      const size = props.size || props.width || 20;
      const className = props.className || 'w-5 h-5 inline-block';
      return (
        <svg 
          xmlns="http://www.w3.org/2000/svg" 
          width={size} 
          height={size} 
          viewBox="0 0 24 24" 
          fill="none" 
          stroke="currentColor" 
          strokeWidth={props.strokeWidth || 2} 
          strokeLinecap="round" 
          strokeLinejoin="round" 
          className={className}
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 8v8M8 12h8" />
        </svg>
      );
    };

    const IconProxy = new Proxy({}, {
      get: (target, prop) => createSvgIcon(prop)
    });

    // Dynamic automatic variable declarations for all unhandled components/icons
    ${autoDeclarations}

    // React Error Boundary to catch render failures
    class ErrorBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { hasError: false, error: null };
      }
      static getDerivedStateFromError(error) {
        return { hasError: true, error };
      }
      componentDidCatch(error, errorInfo) {
        console.error("Preview Render Error:", error, errorInfo);
      }
      render() {
        if (this.state.hasError) {
          return (
            <div style={{ padding: '24px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '12px', margin: '24px', fontFamily: 'sans-serif' }}>
              <h3 style={{ color: '#991b1b', fontWeight: 'bold', margin: '0 0 8px 0' }}>Preview Render Error</h3>
              <p style={{ color: '#7f1d1d', fontSize: '14px', margin: 0 }}>{this.state.error?.toString()}</p>
            </div>
          );
        }
        return this.props.children;
      }
    }

    ${cleanedCode}

    try {
      const root = ReactDOM.createRoot(document.getElementById('app'));
      const TargetComp = typeof ${mainComp} !== 'undefined' ? ${mainComp} : (() => (
        <div style={{ padding: '24px', color: '#64748b', textAlign: 'center', fontFamily: 'sans-serif' }}>
          <h3>Component Rendered</h3>
        </div>
      ));
      root.render(
        <ErrorBoundary>
          <TargetComp />
        </ErrorBoundary>
      );
    } catch (err) {
      document.getElementById('app').innerHTML = '<div style="padding:24px; color:#ef4444; background:#1e293b; border-radius:12px; margin:24px; font-family:sans-serif;"><h3>Execution Error</h3><p>' + err.message + '</p></div>';
    }
  </script>
</body>
</html>`;
  }, [jsxCode]);

  return (
    <div className="flex-1 overflow-y-auto bg-slate-950 p-2 md:p-4 flex flex-col items-center">
      <div className={`w-full bg-white shadow-2xl border border-slate-800 transition-all duration-300 ${viewportClass}`}>
        <iframe
          key={jsxCode?.length || 0}
          srcDoc={srcDocHtml}
          title="Image2React Live Preview"
          className="w-full h-full border-0 bg-white"
          sandbox="allow-scripts allow-modals allow-same-origin"
        />
      </div>
    </div>
  );
}