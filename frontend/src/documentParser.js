import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

export const MAX_FILE_SIZE = 10 * 1024 * 1024;
export const MAX_DOCUMENT_CHARACTERS = 250000;
export const MAX_PDF_PAGES = 250;
export const RAG_CHAR_BUDGET = 15000;
const MAX_SECTION_CHARS = 18000;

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
      : `Lines ${section.startLine}–${section.endLine}`;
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
        throw new Error(`${file.name} has more than the ${MAX_PDF_PAGES}-page limit.`);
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
    throw new Error(`${file.name} has more than the ${MAX_DOCUMENT_CHARACTERS.toLocaleString()}-character limit.`);
  }

  // Ensure individual sections stay well within backend validation limits.
  const boundedSections = [];
  for (const section of sections) {
    if (section.content.length <= MAX_SECTION_CHARS) {
      boundedSections.push(section);
      continue;
    }
    const totalParts = Math.ceil(section.content.length / MAX_SECTION_CHARS);
    for (let part = 0; part < totalParts; part += 1) {
      const slice = section.content.slice(part * MAX_SECTION_CHARS, (part + 1) * MAX_SECTION_CHARS);
      boundedSections.push({
        ...section,
        ref: `${section.ref}_${part + 1}`,
        label: `${section.label} (Part ${part + 1}/${totalParts})`,
        content: slice,
      });
    }
  }

  return {
    id: crypto.randomUUID(),
    name: file.name,
    kind,
    size: file.size,
    pageCount,
    sections: boundedSections,
    content,
  };
}

export function summarizeDocument(document) {
  if (!document) return '';
  const indexedTag = (document.content?.length ?? 0) > RAG_CHAR_BUDGET ? ' · RAG' : '';
  if (document.kind === 'pdf' || document.pageCount) {
    const count = document.pageCount || document.sections?.length || 1;
    return `${count} ${count === 1 ? 'page' : 'pages'}${indexedTag}`;
  }
  if (document.sections?.length) {
    const count = document.sections.length;
    return `${count} ${count === 1 ? 'section' : 'sections'}${indexedTag}`;
  }
  return `Document${indexedTag}`;
}

function tokenizeForRetrieval(text = '') {
  return (text.toLowerCase().match(/[a-z0-9]{2,}/g) ?? []).filter((word) => !STOP_WORDS.has(word));
}

export function retrieveRelevantSections(query = '', documents = [], charBudget = RAG_CHAR_BUDGET) {
  if (!documents?.length) {
    return { filtered: false, totalSections: 0, selectedCount: 0, documents: [] };
  }

  const all = [];
  let order = 0;
  documents.forEach((doc, docIndex) => {
    const list = doc.sections?.length
      ? doc.sections
      : [{
          ref: 's1',
          label: 'Full document',
          page: null,
          title: doc.name,
          startLine: null,
          endLine: null,
          content: doc.content,
        }];
    list.forEach((section) => {
      all.push({ docIndex, order, section });
      order += 1;
    });
  });

  const totalChars = all.reduce((sum, item) => sum + (item.section.content?.length ?? 0), 0);
  if (totalChars <= charBudget || all.length <= 1) {
    return {
      filtered: false,
      totalSections: all.length,
      selectedCount: all.length,
      documents,
    };
  }

  const queryTerms = tokenizeForRetrieval(query);
  const uniqueQuery = [...new Set(queryTerms)];
  const normalizedQuery = query.trim().toLowerCase();

  const docsTokens = all.map((item) =>
    tokenizeForRetrieval(`${item.section.title ?? ''} ${item.section.label} ${item.section.content}`),
  );
  const docFreq = new Map();
  let totalTokenLen = 0;
  for (const tokens of docsTokens) {
    totalTokenLen += tokens.length;
    for (const unique of new Set(tokens)) {
      docFreq.set(unique, (docFreq.get(unique) ?? 0) + 1);
    }
  }

  const avgDocLen = Math.max(1, totalTokenLen / all.length);
  const k1 = 1.5;
  const b = 0.75;
  const n = all.length;

  const scored = all.map((item, idx) => {
    const tokens = docsTokens[idx];
    const tf = new Map();
    for (const token of tokens) {
      tf.set(token, (tf.get(token) ?? 0) + 1);
    }

    let score = 0;
    for (const term of uniqueQuery) {
      const freq = tf.get(term) ?? 0;
      if (!freq) continue;
      const df = docFreq.get(term) ?? 0;
      const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
      const denom = freq + k1 * (1 - b + b * (tokens.length / avgDocLen));
      score += idf * ((freq * (k1 + 1)) / denom);
    }

    const titleLower = (item.section.title ?? '').toLowerCase();
    for (const term of uniqueQuery) {
      if (titleLower.includes(term)) score += 0.6;
    }
    if (normalizedQuery.length >= 8 && item.section.content.toLowerCase().includes(normalizedQuery)) {
      score += 2.5;
    }
    return { item, score };
  });

  scored.sort((a, c) => (c.score !== a.score ? c.score - a.score : a.item.order - c.item.order));

  const chosen = [];
  const chosenSet = new Set();
  let usedChars = 0;

  // Ensure every attached document stays represented so D1/D2... indices remain aligned.
  for (let docIndex = 0; docIndex < documents.length; docIndex += 1) {
    const bestForDoc = scored.find((entry) => entry.item.docIndex === docIndex);
    if (bestForDoc) {
      chosen.push(bestForDoc.item);
      chosenSet.add(bestForDoc.item);
      usedChars += bestForDoc.item.section.content.length;
    }
  }

  for (const entry of scored) {
    if (chosenSet.has(entry.item)) continue;
    const len = entry.item.section.content.length;
    if (usedChars + len > charBudget) continue;
    chosen.push(entry.item);
    chosenSet.add(entry.item);
    usedChars += len;
    if (usedChars >= charBudget) break;
  }

  chosen.sort((a, c) => a.docIndex - c.docIndex || a.order - c.order);

  const grouped = documents.map((doc, docIndex) => {
    const sections = chosen.filter((item) => item.docIndex === docIndex).map((item) => item.section);
    return {
      ...doc,
      sections,
      content: sections.map((s) => s.content).join('\n\n') || doc.content.slice(0, charBudget),
    };
  });

  return {
    filtered: true,
    totalSections: all.length,
    selectedCount: chosen.length,
    documents: grouped,
  };
}

export function serializeDocumentsForApi(documents, query = '') {
  if (!documents?.length) return undefined;
  const plan = retrieveRelevantSections(query, documents);
  return plan.documents.map((doc) => ({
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

function buildSectionCatalog(documents = []) {
  const map = new Map();
  const multiDoc = documents.length > 1;

  documents.forEach((doc, docIndex) => {
    const docId = `D${docIndex + 1}`;
    const sections = doc.sections?.length
      ? doc.sections
      : [{
          ref: 's1',
          label: 'Full document',
          page: null,
          title: doc.name,
          startLine: null,
          endLine: null,
          content: doc.content,
        }];

    sections.forEach((section) => {
      const key = `${docId}:${section.ref}`;
      const shortUnit = section.page
        ? `p. ${section.page}`
        : section.title && !section.title.startsWith('Lines ') && !section.title.startsWith('Line ')
          ? section.title.slice(0, 26) + (section.title.length > 26 ? '…' : '')
          : section.label;
      const inlineLabel = multiDoc ? `${doc.name} · ${shortUnit}` : shortUnit;

      map.set(key.toLowerCase(), {
        key,
        docId,
        docIndex,
        documentId: doc.id ?? `${docId}-${doc.name}`,
        documentName: doc.name,
        documentKind: doc.kind ?? (doc.name.toLowerCase().endsWith('.pdf') ? 'pdf' : 'txt'),
        ref: section.ref,
        label: section.label,
        shortLabel: shortUnit,
        inlineLabel,
        page: section.page ?? null,
        title: section.title ?? null,
        startLine: section.startLine ?? null,
        endLine: section.endLine ?? null,
        content: section.content ?? '',
      });
    });
  });

  return map;
}

function extractTerms(text) {
  return new Set(
    (text.toLowerCase().match(/[a-z0-9]{4,}/g) ?? []).filter((word) => !STOP_WORDS.has(word)),
  );
}

function findBestExcerpt(sectionContent, queryContext = '') {
  const clean = (sectionContent || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  if (clean.length <= 185) return clean;

  const queryTerms = extractTerms(queryContext);
  if (queryTerms.size > 0) {
    const sentences = clean.split(/(?<=[.!?])\s+/);
    let bestSentence = '';
    let bestScore = 0;

    for (const sentence of sentences) {
      const terms = extractTerms(sentence);
      let overlap = 0;
      for (const term of terms) {
        if (queryTerms.has(term)) overlap += 1;
      }
      if (overlap > bestScore) {
        bestScore = overlap;
        bestSentence = sentence;
      }
    }

    if (bestSentence && bestScore > 0) {
      return bestSentence.length > 185 ? `${bestSentence.slice(0, 182).trimEnd()}…` : bestSentence;
    }
  }

  return `${clean.slice(0, 182).trimEnd()}…`;
}

function parseCitationGroup(groupText, catalog) {
  const resolved = [];
  let lastDocId = null;

  for (const part of groupText.split(/[;,]/)) {
    const token = part.trim();
    if (!token) continue;
    const explicit = /^(D\d+)\s*:\s*([ps]\d+)$/i.exec(token);
    if (explicit) {
      lastDocId = explicit[1].toUpperCase();
      const entry = catalog.get(`${lastDocId}:${explicit[2].toLowerCase()}`.toLowerCase());
      if (entry) resolved.push(entry);
      continue;
    }
    const shorthand = /^([ps]\d+)$/i.exec(token);
    if (shorthand && lastDocId) {
      const entry = catalog.get(`${lastDocId}:${shorthand[1]}`.toLowerCase());
      if (entry) resolved.push(entry);
    }
  }

  return resolved;
}

function detectExplicitPageMentions(content, catalog) {
  const matches = [];
  const seen = new Set();
  const entries = [...catalog.values()];
  const pdfEntries = entries.filter((entry) => entry.page != null);
  if (!pdfEntries.length) return matches;

  const regex = /\b(?:pages?|p\.?|pp\.?)\s*(\d{1,3})(?:\s*[-–to]+\s*(\d{1,3}))?/gi;
  let match;
  while ((match = regex.exec(content)) !== null) {
    const start = Number.parseInt(match[1], 10);
    const end = match[2] ? Number.parseInt(match[2], 10) : start;
    if (end < start || end - start > 10) continue;
    for (let page = start; page <= end; page += 1) {
      for (const entry of pdfEntries) {
        if (entry.page === page && !seen.has(entry.key)) {
          seen.add(entry.key);
          matches.push({ ...entry, excerpt: findBestExcerpt(entry.content, content), inferred: false });
        }
      }
    }
  }
  return matches;
}

function detectRelatedSections(content, catalog) {
  const replyTerms = extractTerms(content);
  if (replyTerms.size < 3) return [];

  const scored = [];
  for (const entry of catalog.values()) {
    const sectionTerms = extractTerms(entry.content);
    if (!sectionTerms.size) continue;
    let overlap = 0;
    for (const term of replyTerms) {
      if (sectionTerms.has(term)) overlap += 1;
    }
    if (overlap >= 3) {
      const score = overlap / Math.sqrt(sectionTerms.size + 4);
      scored.push({ entry, overlap, score });
    }
  }

  scored.sort((a, b) => b.score - a.score || b.overlap - a.overlap);
  return scored.slice(0, 3).map(({ entry }) => ({
    ...entry,
    excerpt: findBestExcerpt(entry.content, content),
    inferred: true,
  }));
}

export function resolveMessageCitations(content, documents = [], { pending = false } = {}) {
  if (!content || !documents?.length) {
    return { displayContent: content ?? '', copyContent: content ?? '', citations: [], inferredOnly: false };
  }

  const catalog = buildSectionCatalog(documents);
  const citedMap = new Map();
  const citationRegex = /\[((?:D\d+\s*:\s*[ps]\d+)(?:\s*[;,]\s*(?:D\d+\s*:\s*)?[ps]\d+)*)\]/gi;

  // Hide an incomplete trailing "[D1:..." tag while streaming so tokens don't flicker.
  let safeContent = pending ? content.replace(/\[D\d*(?::[ps]?\d*)?$/i, '') : content;

  const transform = (forCopy) =>
    safeContent.replace(citationRegex, (fullMatch, group, offset) => {
      const entries = parseCitationGroup(group, catalog);
      if (!entries.length) return fullMatch;

      const contextSlice = safeContent.slice(Math.max(0, offset - 180), offset);
      for (const entry of entries) {
        if (!citedMap.has(entry.key)) {
          citedMap.set(entry.key, {
            ...entry,
            excerpt: findBestExcerpt(entry.content, contextSlice),
            inferred: false,
          });
        }
      }

      if (forCopy) {
        return `(${entries.map((entry) => entry.inlineLabel).join(', ')})`;
      }
      return entries.map((entry) => `[${entry.inlineLabel}](#cite-${entry.key})`).join(' ');
    });

  const displayContent = transform(false);
  const copyContent = transform(true);
  let citations = [...citedMap.values()];
  let inferredOnly = false;

  if (!citations.length) {
    citations = detectExplicitPageMentions(content, catalog);
  }
  if (!citations.length && !pending) {
    citations = detectRelatedSections(content, catalog);
    inferredOnly = citations.length > 0;
  }

  return { displayContent, copyContent, citations, inferredOnly };
}
