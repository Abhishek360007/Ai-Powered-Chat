const SENSITIVE_RULES = [
  {
    label: 'API key',
    regex: /\b(?:sk-[A-Za-z0-9_-]{16,}|gsk_[A-Za-z0-9_-]{16,}|gh[pou]_[A-Za-z0-9_]{16,}|AIza[0-9A-Za-z_-]{20,}|AKIA[0-9A-Z]{16}|xox[baprs]-[A-Za-z0-9-]{10,})\b/g,
    replacement: '[REDACTED · API key]',
  },
  {
    label: 'Bearer token',
    regex: /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}\b/gi,
    replacement: 'Bearer [REDACTED · Token]',
  },
  {
    label: 'Credential',
    regex: /\b(password|passwd|secret|api_?key|access_?token|auth_?token|private_?key)\b(\s*[:=]\s*)(["']?)([^\s"',;]{4,})\3/gi,
    replacement: (_, key, sep, quote) => `${key}${sep}${quote}[REDACTED · Credential]${quote}`,
  },
  {
    label: 'Email',
    regex: /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g,
    replacement: '[REDACTED · Email]',
  },
  {
    label: 'Phone number',
    regex: /(?<!\w)(?:\+\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}(?!\w)/g,
    replacement: '[REDACTED · Phone]',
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

export function analyzeConversationPrivacy(messages = [], hiddenIds = new Set()) {
  let totalMatches = 0;
  const categories = new Set();
  const perMessageMatches = new Map();
  let hasDocuments = false;

  for (const message of messages) {
    if (message.documents?.length) hasDocuments = true;
    const combined = collectTextsForMessage(message).join('\n');
    const info = detectSensitiveMatches(combined);
    perMessageMatches.set(message.id, info);
    if (!hiddenIds.has(message.id)) {
      totalMatches += info.count;
      info.categories.forEach((cat) => categories.add(cat));
    }
  }

  return {
    totalMatches,
    categories: [...categories],
    perMessageMatches,
    hasDocuments,
  };
}

export function buildSharePayload({
  conversation,
  hiddenIds = new Set(),
  redactSecrets = true,
  hideDocuments = false,
}) {
  const cleanText = (value) => (redactSecrets ? redactSensitiveText(value ?? '') : (value ?? ''));
  const included = (conversation.messages ?? [])
    .filter((message) => !message.pending && !hiddenIds.has(message.id))
    .map((message) => {
      const sanitized = {
        id: message.id,
        role: message.role,
        content: cleanText(message.content),
        createdAt: message.createdAt,
        ...(message.error ? { error: message.error } : {}),
        ...(message.stopped ? { stopped: true } : {}),
      };

      if (!hideDocuments && message.documents?.length) {
        sanitized.documents = message.documents.map((doc) => ({
          id: doc.id,
          name: doc.name,
          kind: doc.kind,
          pageCount: doc.pageCount ?? null,
          content: cleanText(doc.content),
          ...(doc.sections?.length
            ? {
                sections: doc.sections.map((section) => ({
                  ...section,
                  content: cleanText(section.content),
                })),
              }
            : {}),
        }));
      }

      if (message.comparison) {
        sanitized.comparison = {
          models: message.comparison.models,
          preferredIndex: message.comparison.preferredIndex ?? 0,
          ...(message.comparison.aiSummary ? { aiSummary: cleanText(message.comparison.aiSummary) } : {}),
          branches: message.comparison.branches.map((branch) => ({
            model: branch.model,
            temperatureOverride: branch.temperatureOverride ?? null,
            content: cleanText(branch.content),
            pending: false,
            error: branch.error ?? null,
            stopped: Boolean(branch.stopped),
            durationMs: branch.durationMs ?? null,
          })),
        };
      }

      return sanitized;
    });

  return {
    conversationId: conversation.id,
    title: cleanText(conversation.title) || 'Shared chat',
    messages: included,
    redacted: Boolean(redactSecrets),
    hiddenCount: hiddenIds.size,
    documentsHidden: Boolean(hideDocuments),
  };
}

export function shareUrl(token) {
  return `${window.location.origin}/?share=${encodeURIComponent(token)}`;
}
