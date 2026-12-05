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

function isPlainTextHeading(line, nextLine, prevBlank, nextBlank) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 80) return null;
  if (nextLine && /^(=|-){3,}\s*$/.test(nextLine.trim())) {
    return { title: trimmed, consumeNext: true };
  }
  const numbered = /^(?:section|chapter|part)?\s*\d+(?:\.\d+)*[.):-]?\s+([A-Z][\w\s,&/'()-]{2,65})$/.exec(trimmed);
  if (numbered && (prevBlank || nextBlank) && !/[.!?]$/.test(trimmed)) {
    return { title: trimmed, consumeNext: false };
  }
  if (
    prevBlank &&
    nextBlank &&
    trimmed.length >= 4 &&
    trimmed.length <= 56 &&
    /^[A-Z0-9][A-Z0-9\s,&/'():-]+$/.test(trimmed) &&
    /[A-Z]{2}/.test(trimmed)
  ) {
    return { title: trimmed, consumeNext: false };
  }
  return null;
}

function chunkPlainLines(lines) {
  const groups = [];
  let start = 0;

  while (start < lines.length && !lines[start].trim()) start += 1;
  if (start >= lines.length) return [];

  let currentLines = [];
  let chunkStart = start + 1;

  for (let i = start; i < lines.length; i += 1) {
    const line = lines[i];
    const textSoFar = currentLines.join('\n');
    if (line.trim() === '' && textSoFar.length >= 900) {
      const endLine = i;
      groups.push({
        title: null,
        startLine: chunkStart,
        endLine,
        content: textSoFar.trim(),
      });
      currentLines = [];
      while (i + 1 < lines.length && !lines[i + 1].trim()) i += 1;
      chunkStart = i + 2;
      continue;
    }
    currentLines.push(line);
  }

  const remaining = currentLines.join('\n').trim();
  if (remaining) {
    groups.push({
      title: null,
      startLine: chunkStart,
      endLine: lines.length,
      content: remaining,
    });
  }
  return groups;
}

export function splitTextIntoSections(text, isMarkdown = false) {
  const normalized = text.replace(/\r\n?/g, '\n');
  const lines = normalized.split('\n');
  const headingMatches = [];
  let inCodeFence = false;

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      inCodeFence = !inCodeFence;
      continue;
    }
    if (inCodeFence) continue;

    if (isMarkdown) {
      const md = /^#{1,4}\s+(.+?)\s*#*$/.exec(line.trim());
      if (md) {
        headingMatches.push({ lineIndex: i, title: md[1].trim(), skipNext: false });
        continue;
      }
    }

    const prevBlank = i === 0 || !lines[i - 1].trim();
    const nextBlank = i === lines.length - 1 || !lines[i + 1].trim();
    const plain = isPlainTextHeading(line, lines[i + 1], prevBlank, nextBlank);
    if (plain) {
      headingMatches.push({
        lineIndex: i,
        title: plain.title,
        skipNext: plain.consumeNext,
      });
      if (plain.consumeNext) i += 1;
    }
  }

  const rawSections = [];
  if (headingMatches.length > 0) {
    const firstHeadingLine = headingMatches[0].lineIndex;
    const preamble = lines.slice(0, firstHeadingLine).join('\n').trim();
    if (preamble) {
      rawSections.push({
        title: 'Introduction',
        startLine: 1,
        endLine: firstHeadingLine,
        content: preamble,
      });
    }

    for (let h = 0; h < headingMatches.length; h += 1) {
      const current = headingMatches[h];
      const next = headingMatches[h + 1];
      const endIndex = next ? next.lineIndex : lines.length;
      const slice = lines.slice(current.lineIndex, endIndex).join('\n').trim();
      if (!slice) continue;
      rawSections.push({
        title: current.title,
        startLine: current.lineIndex + 1,
        endLine: endIndex,
        content: slice,
      });
    }
  }

  const finalized = rawSections.length > 0 ? rawSections : chunkPlainLines(lines);

  return finalized.map((section, index) => {
    const rangeLabel = section.startLine === section.endLine
      ? `Line ${section.startLine}`
      : `Lines ${section.startLine}â€“${section.endLine}`;
    const label = section.title
      ? `Section ${index + 1}: ${section.title}`
      : rangeLabel;
    return {
      ref: `s${index + 1}`,
      label,
      page: null,
      title: section.title || rangeLabel,
      startLine: section.startLine,
      endLine: section.endLine,
      content: section.content,
    };
  });
}

export async function extractDocument(file) {
  const extension = file.name.split('.').pop()?.toLocaleLowerCase();
  if (!['txt', 'md', 'markdown', 'pdf'].includes(extension)) {
    throw new Error('Choose a TXT, Markdown, or PDF file.');
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new Error(`${file.name} is larger than the 10 MB limit.`);
  }

  let content = '';
  let sections = [];
  let pageCount = null;
  const kind = extension === 'pdf' ? 'pdf' : extension === 'txt' ? 'txt' : 'md';

  if (extension === 'pdf') {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;
    const loadingTask = pdfjs.getDocument({ data: await file.arrayBuffer() });
    try {
      const pdf = await loadingTask.promise;
      if (pdf.numPages > MAX_PDF_PAGES) {
        throw new Error(`${file.name} has more than the 50-page limit.`);
      }
      pageCount = pdf.numPages;
      const pages = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const text = await page.getTextContent();
        const pageText = normalizeLineText(text.items);
        if (pageText) {
          pages.push(pageText);
          sections.push({
            ref: `p${pageNumber}`,
            label: `Page ${pageNumber}`,
            page: pageNumber,
            title: detectPageTitle(pageText),
            startLine: null,
            endLine: null,
            content: pageText,
          });
        }
      }
      content = pages.join('\n\n');
    } finally {
      await loadingTask.destroy();
    }
  } else {
    content = await file.text();
    if (content.trim()) {
      sections = splitTextIntoSections(content, kind === 'md');
    }
  }

  if (!content.trim()) {
    throw new Error(`${file.name} does not contain readable text.`);
  }
  if (content.length > MAX_DOCUMENT_CHARACTERS) {
    throw new Error(`${file.name} has more than the 20,000-character limit.`);
  }

  return {
    id: crypto.randomUUID(),
    name: file.name,
    kind,
    size: file.size,
    pageCount,
    sections,
    content,
  };
}

export function summarizeDocument(document) {
  if (!document) return '';
  if (document.kind === 'pdf' || document.pageCount) {
    const count = document.pageCount || document.sections?.length || 1;
    return `${count} ${count === 1 ? 'page' : 'pages'}`;
  }
  if (document.sections?.length) {
    const count = document.sections.length;
    return `${count} ${count === 1 ? 'section' : 'sections'}`;
  }
  return 'Document';
}

export function serializeDocumentsForApi(documents) {
  if (!documents?.length) return undefined;
  return documents.map((doc) => ({
    name: doc.name,
    content: doc.content,
    ...(doc.sections?.length
      ? {
          sections: doc.sections.map((section) => ({
            ref: section.ref,
            label: section.label,
            page: section.page ?? null,
            title: section.title ?? null,
            startLine: section.startLine ?? null,
            endLine: section.endLine ?? null,
            content: section.content,
          })),
        }
      : {}),
  }));
}
