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

export function countWords(text) {
  const trimmed = (text ?? '').trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

export function formatDuration(ms) {
  if (!Number.isFinite(ms) || ms < 0) return null;
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

function collectTermFrequency(text) {
  const counts = new Map();
  const display = new Map();
  const matches = (text ?? '').match(/[A-Za-z0-9][A-Za-z0-9_-]{2,}/g) ?? [];
  for (const token of matches) {
    const lower = token.toLowerCase();
    if (STOP_WORDS.has(lower)) continue;
    counts.set(lower, (counts.get(lower) ?? 0) + 1);
    if (!display.has(lower)) display.set(lower, token);
  }
  return { counts, display };
}

function topUniqueTerms(source, other, limit = 5) {
  return [...source.counts.entries()]
    .filter(([term]) => !other.counts.has(term))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([term]) => source.display.get(term));
}

export function computeComparisonMetrics(textA = '', textB = '', durationMsA = null, durationMsB = null) {
  const wordsA = countWords(textA);
  const wordsB = countWords(textB);
  const linesA = textA.trim() ? textA.replace(/\r\n?/g, '\n').split('\n').length : 0;
  const linesB = textB.trim() ? textB.replace(/\r\n?/g, '\n').split('\n').length : 0;

  const termsA = collectTermFrequency(textA);
  const termsB = collectTermFrequency(textB);
  let similarityPct = 0;

  if (textA.trim() && textA.trim() === textB.trim()) {
    similarityPct = 100;
  } else if (termsA.counts.size > 0 || termsB.counts.size > 0) {
    let intersection = 0;
    for (const term of termsA.counts.keys()) {
      if (termsB.counts.has(term)) intersection += 1;
    }
    const union = new Set([...termsA.counts.keys(), ...termsB.counts.keys()]).size;
    similarityPct = union > 0 ? Math.round((intersection / union) * 100) : 0;
  }

  return {
    wordsA,
    wordsB,
    linesA,
    linesB,
    charsA: textA.length,
    charsB: textB.length,
    durationMsA,
    durationMsB,
    similarityPct,
    uniqueTermsA: topUniqueTerms(termsA, termsB),
    uniqueTermsB: topUniqueTerms(termsB, termsA),
  };
}
