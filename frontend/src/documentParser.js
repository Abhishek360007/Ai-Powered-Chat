import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export const MAX_FILE_SIZE = 10 * 1024 * 1024;
export const MAX_DOCUMENT_CHARACTERS = 20000;
export const MAX_PDF_PAGES = 50;

const STOP_WORDS = new Set([
  'about', 'above', 'after', 'again', 'against', 'all', 'also', 'among', 'and', 'any', 'are',
  'because', 'been', 'before', 'being', 'below', 'between', 'both', 'but', 'can', 'could',
  'did', 'does', 'doing', 'done', 'down', 'during', 'each', 'either', 'else', 'even', 'every',
  'for', 'from', 'further', 'had', 'has', 'have', 'having', 'here', 'hers', 'herself', 'him',
  'himself', 'his', 'how', 'however', 'into', 'its', 'itself', 'just', 'like', 'many', 'may',
  'might', 'more', 'most', 'much', 'must', 'neither', 'nor', 'not', 'now', 'off', 'often',
  'once', 'only', 'other', 'our', 'ours', 'ourselves', 'out', 'over', 'own', 'same', 'she',
  'should', 'since', 'some', 'such', 'than', 'that', 'the', 'their', 'theirs', 'them',
  'themselves', 'then', 'there', 'these', 'they', 'this', 'those', 'through', 'thus', 'too',
  'under', 'until', 'very', 'was', 'were', 'what', 'when', 'where', 'which', 'while', 'who',
  'whom', 'why', 'will', 'with', 'within', 'without', 'would', 'you', 'your', 'yours',
]);

function normalizeLineText(items) {
  const lines = [];
  let currentLine = '';
  let lastY = null;

  for (const item of items) {
    const str = item.str ?? '';
    const y = Array.isArray(item.transform) ? item.transform[5] : null;
    const lineJump = lastY !== null && y !== null && Math.abs(lastY - y) > 4;

    if (lineJump && currentLine.trim()) {
      lines.push(currentLine.trimEnd());
      currentLine = '';
    }

    if (str) {
      if (currentLine && !currentLine.endsWith(' ') && !str.startsWith(' ')) {
        currentLine += ' ';
      }
      currentLine += str;
    }

    if (item.hasEOL) {
      lines.push(currentLine.trimEnd());
      currentLine = '';
      lastY = null;
    } else if (y !== null) {
      lastY = y;
    }
  }

  if (currentLine.trim()) {
    lines.push(currentLine.trimEnd());
  }

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function detectPageTitle(pageText) {
  const firstLine = pageText.split('\n').map((line) => line.trim()).find(Boolean);
  if (!firstLine) return null;
  if (firstLine.length < 3 || firstLine.length > 72) return null;
  if (/^(page\s+)?\d+(\s+of\s+\d+)?$/i.test(firstLine)) return null;
  if (/[.,;:!?]$/.test(firstLine)) return null;
  return firstLine;
}
