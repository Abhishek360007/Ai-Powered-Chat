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

function lcsOps(left, right) {
  const m = left.length;
  const n = right.length;
  if (m * n > 90000) {
    // Safety fallback for unusually huge outputs: treat as simple prefix/suffix + middle diff.
    let prefix = 0;
    while (prefix < m && prefix < n && left[prefix] === right[prefix]) prefix += 1;
    let suffix = 0;
    while (suffix < m - prefix && suffix < n - prefix && left[m - 1 - suffix] === right[n - 1 - suffix]) {
      suffix += 1;
    }
    const ops = [];
    for (let i = 0; i < prefix; i += 1) ops.push({ type: 'same', left: left[i], right: right[i] });
    for (let i = prefix; i < m - suffix; i += 1) ops.push({ type: 'removed', left: left[i] });
    for (let j = prefix; j < n - suffix; j += 1) ops.push({ type: 'added', right: right[j] });
    for (let k = 0; k < suffix; k += 1) {
      ops.push({ type: 'same', left: left[m - suffix + k], right: right[n - suffix + k] });
    }
    return ops;
  }

  const dp = Array.from({ length: m + 1 }, () => new Uint16Array(n + 1));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i][j] = left[i] === right[j]
        ? dp[i + 1][j + 1] + 1
        : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const ops = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (left[i] === right[j]) {
      ops.push({ type: 'same', left: left[i], right: right[j] });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ type: 'removed', left: left[i] });
      i += 1;
    } else {
      ops.push({ type: 'added', right: right[j] });
      j += 1;
    }
  }
  while (i < m) {
    ops.push({ type: 'removed', left: left[i] });
    i += 1;
  }
  while (j < n) {
    ops.push({ type: 'added', right: right[j] });
    j += 1;
  }
  return ops;
}

function diffLineWords(lineA, lineB) {
  const tokensA = lineA.split(/(\s+)/);
  const tokensB = lineB.split(/(\s+)/);
  const ops = lcsOps(tokensA, tokensB);
  const leftTokens = [];
  const rightTokens = [];

  for (const op of ops) {
    if (op.type === 'same') {
      leftTokens.push({ text: op.left, changed: false });
      rightTokens.push({ text: op.right, changed: false });
    } else if (op.type === 'removed') {
      leftTokens.push({ text: op.left, changed: true });
    } else {
      rightTokens.push({ text: op.right, changed: true });
    }
  }

  return { leftTokens, rightTokens };
}

export function computeSplitDiff(textA = '', textB = '') {
  const linesA = textA ? textA.replace(/\r\n?/g, '\n').split('\n') : [];
  const linesB = textB ? textB.replace(/\r\n?/g, '\n').split('\n') : [];
  const ops = lcsOps(linesA, linesB);

  const rows = [];
  let leftNum = 1;
  let rightNum = 1;
  let sameCount = 0;
  let diffCount = 0;

  let index = 0;
  while (index < ops.length) {
    if (ops[index].type === 'same') {
      sameCount += 1;
      rows.push({
        type: 'same',
        leftNumber: leftNum,
        rightNumber: rightNum,
        leftText: ops[index].left,
        rightText: ops[index].right,
        leftTokens: null,
        rightTokens: null,
      });
      leftNum += 1;
      rightNum += 1;
      index += 1;
      continue;
    }

    const removed = [];
    const added = [];
    while (index < ops.length && ops[index].type !== 'same') {
      if (ops[index].type === 'removed') removed.push(ops[index].left);
      else added.push(ops[index].right);
      index += 1;
    }

    const maxLen = Math.max(removed.length, added.length);
    for (let k = 0; k < maxLen; k += 1) {
      const hasLeft = k < removed.length;
      const hasRight = k < added.length;
      diffCount += 1;

      if (hasLeft && hasRight) {
        const { leftTokens, rightTokens } = diffLineWords(removed[k], added[k]);
        rows.push({
          type: 'changed',
          leftNumber: leftNum,
          rightNumber: rightNum,
          leftText: removed[k],
          rightText: added[k],
          leftTokens,
          rightTokens,
        });
        leftNum += 1;
        rightNum += 1;
      } else if (hasLeft) {
        rows.push({
          type: 'removed',
          leftNumber: leftNum,
          rightNumber: null,
          leftText: removed[k],
          rightText: '',
          leftTokens: null,
          rightTokens: null,
        });
        leftNum += 1;
      } else {
        rows.push({
          type: 'added',
          leftNumber: null,
          rightNumber: rightNum,
          leftText: '',
          rightText: added[k],
          leftTokens: null,
          rightTokens: null,
        });
        rightNum += 1;
      }
    }
  }

  return { rows, sameCount, diffCount };
}
