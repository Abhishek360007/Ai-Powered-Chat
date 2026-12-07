const SENSITIVE_RULES = [
  {
    label: 'API key',
    regex: /\b(?:sk-[A-Za-z0-9_-]{16,}|gsk_[A-Za-z0-9_-]{16,}|gh[pou]_[A-Za-z0-9_]{16,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,})\b/g,
    replacement: '[REDACTED Â· API key]',
  },
  {
    label: 'Bearer token',
    regex: /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}\b/gi,
    replacement: 'Bearer [REDACTED Â· Token]',
  },
  {
    label: 'Credential',
    regex: /\b(password|passwd|secret|api_?key|access_?token|auth_?token|private_?key)\b(\s*[:=]\s*)(["']?)([^\s"',;]{4,})\3/gi,
    replacement: (_, key, sep, quote) => `${key}${sep}${quote}[REDACTED Â· Credential]${quote}`,
  },
  {
    label: 'Email',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replacement: '[REDACTED Â· Email]',
  },
  {
    label: 'Phone number',
    regex: /(?<!\w)(?:\+\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}(?!\w)/g,
    replacement: '[REDACTED Â· Phone]',
  },
];

function collectTextsForMessage(message) {
  const texts = [message.content ?? ''];
  if (message.comparison?.branches) {
    for (const branch of message.comparison.branches) {
      texts.push(branch.content ?? '');
    }
  }
  if (message.comparison?.aiSummary) {
    texts.push(message.comparison.aiSummary);
  }
  return texts;
}

export function detectSensitiveMatches(text) {
  if (!text) return { count: 0, categories: [] };
  let count = 0;
  const categories = [];

  for (const rule of SENSITIVE_RULES) {
    rule.regex.lastIndex = 0;
    const matches = text.match(rule.regex);
    if (matches?.length) {
      count += matches.length;
      categories.push(rule.label);
    }
  }
  return { count, categories };
}

export function redactSensitiveText(text) {
  if (!text) return '';
  let result = text;
  for (const rule of SENSITIVE_RULES) {
    rule.regex.lastIndex = 0;
    result = result.replace(rule.regex, rule.replacement);
  }
  return result;
}
