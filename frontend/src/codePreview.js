const BLOCKED_SVG_TAGS = new Set([
  'script',
  'foreignobject',
  'iframe',
  'object',
  'embed',
  'audio',
  'video',
]);

const URL_ATTRS = new Set(['href', 'xlink:href', 'src', 'action', 'formaction']);

let mermaidRenderCounter = 0;

/** Returns 'html', 'svg', 'mermaid', or null when a code language is not previewable. */
export function getPreviewKind(language) {
  const normalized = (language ?? '').trim().toLowerCase();
  if (normalized === 'html' || normalized === 'htm') return 'html';
  if (normalized === 'svg') return 'svg';
  if (normalized === 'mermaid' || normalized === 'mmd') return 'mermaid';
  return null;
}

/** Wraps HTML fragments in a clean standalone document while leaving full documents intact. */
export function buildHtmlSrcDoc(rawHtml = '', theme = 'dark') {
  const trimmed = String(rawHtml ?? '').trim();
  if (!trimmed) return '';
  if (/<!doctype\s+html/i.test(trimmed) || /<html[\s>]/i.test(trimmed)) {
    return trimmed;
  }

  const isDark = theme === 'dark';
  const bg = isDark ? '#181614' : '#ffffff';
  const fg = isDark ? '#f2ede6' : '#1e1b18';
  const muted = isDark ? '#b5ada3' : '#6b645c';

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 16px;
      background: ${bg};
      color: ${fg};
      font-family: Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
      line-height: 1.5;
    }
    a { color: inherit; }
    .muted { color: ${muted}; }
  </style>
</head>
<body>
${trimmed}
</body>
</html>`;
}

/** Sanitizes SVG markup via DOMParser, stripping active script tags, event handlers, and unsafe URLs. */
export function sanitizeSvgMarkup(rawSvg = '') {
  const trimmed = String(rawSvg ?? '').trim();
  if (!trimmed) {
    return { ok: false, error: 'SVG code block is empty.' };
  }
  if (typeof DOMParser === 'undefined' || typeof XMLSerializer === 'undefined') {
    return { ok: false, error: 'SVG preview requires a browser DOM environment.' };
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(trimmed, 'image/svg+xml');
  const parserError = doc.querySelector('parsererror');
  const root = doc.documentElement;

  if (parserError || !root || root.localName.toLowerCase() !== 'svg') {
    return { ok: false, error: 'Invalid SVG markup. Check for unclosed tags or syntax errors.' };
  }

  if (!root.getAttribute('xmlns')) {
    root.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  }

  const queue = [root];
  while (queue.length > 0) {
    const node = queue.shift();
    for (const child of [...node.children]) {
      const tag = child.localName.toLowerCase();
      if (BLOCKED_SVG_TAGS.has(tag)) {
        child.remove();
        continue;
      }
      if (tag === 'style') {
        const text = child.textContent ?? '';
        if (/@import|javascript:|expression\s*\(/i.test(text)) {
          child.textContent = text
            .replace(/@import[^;]*;/gi, '')
            .replace(/javascript:/gi, '')
            .replace(/expression\s*\(/gi, '/* blocked */(');
        }
      }
      queue.push(child);
    }

    for (const attr of [...node.attributes]) {
      const name = attr.name.toLowerCase();
      const val = (attr.value ?? '').trim();
      if (name.startsWith('on')) {
        node.removeAttribute(attr.name);
        continue;
      }
      if (URL_ATTRS.has(name) && /^(javascript|vbscript):|^data:text\/html/i.test(val)) {
        node.removeAttribute(attr.name);
      }
    }
  }

  return { ok: true, svg: new XMLSerializer().serializeToString(root) };
}

/** Lazy-loads Mermaid and renders a diagram string to SVG under strict security settings. */
export async function renderMermaidSvg(source = '', { theme = 'dark' } = {}) {
  const trimmed = String(source ?? '').trim();
  if (!trimmed) {
    throw new Error('Mermaid diagram block is empty.');
  }

  const { default: mermaid } = await import('mermaid');
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: theme === 'dark' ? 'dark' : 'default',
    fontFamily: 'inherit',
  });

  mermaidRenderCounter += 1;
  const renderId = `nova-mermaid-${mermaidRenderCounter}-${Math.random().toString(36).slice(2, 7)}`;

  try {
    const result = await mermaid.render(renderId, trimmed);
    return result.svg;
  } catch (err) {
    if (typeof document !== 'undefined') {
      document.getElementById(`d${renderId}`)?.remove();
    }
    throw err;
  }
}

/** Builds filename, MIME type, and file contents for downloading a previewable block. */
export function getDownloadPayload(kind, rawCode = '', renderedSvg = '', theme = 'dark') {
  if (kind === 'html') {
    return {
      filename: 'nova-preview.html',
      mime: 'text/html;charset=utf-8',
      content: buildHtmlSrcDoc(rawCode, theme),
    };
  }
  if (kind === 'svg') {
    return {
      filename: 'nova-graphic.svg',
      mime: 'image/svg+xml;charset=utf-8',
      content: renderedSvg || rawCode,
    };
  }
  if (renderedSvg) {
    return {
      filename: 'nova-diagram.svg',
      mime: 'image/svg+xml;charset=utf-8',
      content: renderedSvg,
    };
  }
  return {
    filename: 'nova-diagram.mmd',
    mime: 'text/plain;charset=utf-8',
    content: rawCode,
  };
}
