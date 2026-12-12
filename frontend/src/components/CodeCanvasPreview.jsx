import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FiAlertTriangle,
  FiCode,
  FiDownload,
  FiEye,
  FiMaximize2,
  FiX,
  FiZoomIn,
  FiZoomOut,
} from 'react-icons/fi';
import {
  buildHtmlSrcDoc,
  getDownloadPayload,
  renderMermaidSvg,
  sanitizeSvgMarkup,
} from '../codePreview.js';

function useDocumentTheme() {
  const [theme, setTheme] = useState(
    () => (typeof document !== 'undefined' ? document.documentElement.dataset.theme || 'dark' : 'dark'),
  );

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return undefined;
    const target = document.documentElement;
    const observer = new MutationObserver(() => {
      setTheme(target.dataset.theme || 'dark');
    });
    observer.observe(target, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  return theme;
}

function triggerDownload({ filename, mime, content }) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function PreviewSurface({
  kind,
  code,
  theme,
  zoom = 1,
  expanded = false,
  mermaidState,
  onSwitchToCode,
}) {
  const htmlDoc = useMemo(
    () => (kind === 'html' ? buildHtmlSrcDoc(code, theme) : ''),
    [kind, code, theme],
  );

  const svgResult = useMemo(
    () => (kind === 'svg' ? sanitizeSvgMarkup(code) : null),
    [kind, code],
  );

  if (kind === 'html') {
    return (
      <iframe
        className={`code-preview-iframe${expanded ? ' is-expanded' : ''}`}
        sandbox="allow-scripts"
        srcDoc={htmlDoc}
        title="Sandboxed HTML live preview"
      />
    );
  }

  if (kind === 'svg') {
    if (!svgResult?.ok) {
      return (
        <div className="code-preview-error" role="alert">
          <FiAlertTriangle aria-hidden="true" />
          <span>{svgResult?.error || 'Could not render SVG preview.'}</span>
          {onSwitchToCode && (
            <button type="button" className="copy-btn" onClick={onSwitchToCode}>
              View code
            </button>
          )}
        </div>
      );
    }

    return (
      <div className={`code-preview-stage${expanded ? ' is-expanded' : ''}`}>
        <div
          className="code-preview-svg"
          style={zoom !== 1 ? { transform: `scale(${zoom})`, transformOrigin: 'top center' } : undefined}
          dangerouslySetInnerHTML={{ __html: svgResult.svg }}
        />
      </div>
    );
  }

  if (mermaidState.loading) {
    return (
      <div className="code-preview-status" role="status">
        Rendering Mermaid diagram…
      </div>
    );
  }

  if (mermaidState.error) {
    return (
      <div className="code-preview-error" role="alert">
        <FiAlertTriangle aria-hidden="true" />
        <span>Could not render Mermaid diagram: {mermaidState.error}</span>
        {onSwitchToCode && (
          <button type="button" className="copy-btn" onClick={onSwitchToCode}>
            View code
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={`code-preview-stage${expanded ? ' is-expanded' : ''}`}>
      <div
        className="code-preview-svg"
        style={zoom !== 1 ? { transform: `scale(${zoom})`, transformOrigin: 'top center' } : undefined}
        dangerouslySetInnerHTML={{ __html: mermaidState.svg }}
      />
    </div>
  );
}

function CanvasExpandedModal({
  kind,
  language,
  code,
  theme,
  mermaidState,
  copyAction,
  onDownload,
  onClose,
}) {
  const dialog = useRef(null);
  const [modalMode, setModalMode] = useState('preview');
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  const supportsZoom = kind === 'svg' || kind === 'mermaid';

  return (
    <dialog
      ref={dialog}
      className="account-dialog canvas-dialog"
      aria-labelledby="canvas-modal-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="study-header">
        <div className="canvas-modal-title-row">
          <h2 id="canvas-modal-title">{language.toUpperCase()} Canvas</h2>
          <div className="code-mode-toggle" role="group" aria-label="Canvas view mode">
            <button
              type="button"
              className={`code-mode-btn${modalMode === 'preview' ? ' active' : ''}`}
              aria-pressed={modalMode === 'preview'}
              onClick={() => setModalMode('preview')}
            >
              <FiEye aria-hidden="true" />
              <span>Preview</span>
            </button>
            <button
              type="button"
              className={`code-mode-btn${modalMode === 'code' ? ' active' : ''}`}
              aria-pressed={modalMode === 'code'}
              onClick={() => setModalMode('code')}
            >
              <FiCode aria-hidden="true" />
              <span>Code</span>
            </button>
          </div>
        </div>
        <div className="canvas-modal-actions">
          {supportsZoom && modalMode === 'preview' && (
            <div className="canvas-zoom-controls" role="group" aria-label="Diagram zoom">
              <button
                type="button"
                className="copy-btn"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                aria-label="Zoom out"
                title="Zoom out"
              >
                <FiZoomOut aria-hidden="true" />
              </button>
              <button
                type="button"
                className="copy-btn"
                onClick={() => setZoom(1)}
                title="Reset zoom"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                className="copy-btn"
                onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                aria-label="Zoom in"
                title="Zoom in"
              >
                <FiZoomIn aria-hidden="true" />
              </button>
            </div>
          )}
          <button
            type="button"
            className="copy-btn"
            onClick={onDownload}
            aria-label="Download canvas"
            title="Download file"
          >
            <FiDownload aria-hidden="true" />
            <span>Download</span>
          </button>
          {copyAction}
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close canvas viewer"
          >
            <FiX />
          </button>
        </div>
      </div>

      <div className="canvas-modal-body">
        {modalMode === 'preview' ? (
          <PreviewSurface
            kind={kind}
            code={code}
            theme={theme}
            zoom={zoom}
            expanded
            mermaidState={mermaidState}
            onSwitchToCode={() => setModalMode('code')}
          />
        ) : (
          <pre className="canvas-modal-code"><code>{code}</code></pre>
        )}
      </div>
    </dialog>
  );
}

/** Renders an interactive Preview/Code toggle, download action, and modal canvas for html/svg/mermaid blocks. */
export default function CodeCanvasBlock({
  kind,
  language,
  code,
  pending = false,
  copyAction,
  preProps,
  children,
}) {
  const theme = useDocumentTheme();
  const [manualMode, setManualMode] = useState(null);
  const [expanded, setExpanded] = useState(false);
  const [mermaidState, setMermaidState] = useState({ loading: false, svg: '', error: '' });

  const mode = manualMode ?? (!pending ? 'preview' : 'code');
  const shouldRenderMermaid = kind === 'mermaid' && (mode === 'preview' || expanded);

  useEffect(() => {
    if (!shouldRenderMermaid) return undefined;
    let cancelled = false;
    setMermaidState((prev) => ({ ...prev, loading: true, error: '' }));

    renderMermaidSvg(code, { theme })
      .then((svg) => {
        if (!cancelled) {
          setMermaidState({ loading: false, svg, error: '' });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setMermaidState({
            loading: false,
            svg: '',
            error: err?.message || 'Invalid Mermaid syntax.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [shouldRenderMermaid, code, theme]);

  const handleDownload = () => {
    const renderedSvg = kind === 'svg'
      ? sanitizeSvgMarkup(code).svg
      : mermaidState.svg;
    triggerDownload(getDownloadPayload(kind, code, renderedSvg, theme));
  };

  return (
    <div className={`code-block is-previewable${mode === 'preview' ? ' is-preview-open' : ''}`}>
      <div className="code-head">
        <div className="code-head-left">
          <span>{language || kind}</span>
          <div className="code-mode-toggle" role="group" aria-label="View mode">
            <button
              type="button"
              className={`code-mode-btn${mode === 'preview' ? ' active' : ''}`}
              aria-pressed={mode === 'preview'}
              onClick={() => setManualMode('preview')}
            >
              <FiEye aria-hidden="true" />
              <span>Preview</span>
            </button>
            <button
              type="button"
              className={`code-mode-btn${mode === 'code' ? ' active' : ''}`}
              aria-pressed={mode === 'code'}
              onClick={() => setManualMode('code')}
            >
              <FiCode aria-hidden="true" />
              <span>Code</span>
            </button>
          </div>
        </div>
        <div className="code-head-actions">
          <button
            type="button"
            className="copy-btn"
            onClick={handleDownload}
            aria-label="Download"
            title="Download file"
          >
            <FiDownload aria-hidden="true" />
            <span>Download</span>
          </button>
          <button
            type="button"
            className="copy-btn"
            onClick={() => setExpanded(true)}
            aria-label="Expand preview"
            title="Open expanded canvas"
          >
            <FiMaximize2 aria-hidden="true" />
            <span>Expand</span>
          </button>
          {copyAction}
        </div>
      </div>

      {mode === 'preview' ? (
        <PreviewSurface
          kind={kind}
          code={code}
          theme={theme}
          mermaidState={mermaidState}
          onSwitchToCode={() => setManualMode('code')}
        />
      ) : (
        <pre {...preProps}>{children}</pre>
      )}

      {expanded && (
        <CanvasExpandedModal
          kind={kind}
          language={language}
          code={code}
          theme={theme}
          mermaidState={mermaidState}
          copyAction={copyAction}
          onDownload={handleDownload}
          onClose={() => setExpanded(false)}
        />
      )}
    </div>
  );
}
