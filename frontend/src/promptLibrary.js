export const PROMPT_STORAGE_KEY = 'nova.prompt-library.v1';

export const PROMPT_CATEGORIES = ['Coding', 'Study', 'Writing', 'Analysis', 'General'];

export const DEFAULT_TEMPLATES = [
  {
    id: 'starter-explain-code',
    title: 'Explain this code',
    category: 'Coding',
    pinned: true,
    content: 'Explain what this code does step by step, call out edge cases or potential bugs, and suggest clean improvements:\n\n{{code}}',
    updatedAt: 1700000005000,
    usageCount: 0,
  },
  {
    id: 'starter-revision-plan',
    title: 'Make a revision plan',
    category: 'Study',
    pinned: true,
    content: 'Create a structured {{days}}-day revision plan for {{topic}} with daily goals, active recall exercises, and quick self-check questions.',
    updatedAt: 1700000004000,
    usageCount: 0,
  },
  {
    id: 'starter-summarize-points',
    title: 'Summarize key points',
    category: 'Writing',
    pinned: false,
    content: 'Summarize the key takeaways from {{source}} in 5 clear bullet points, highlighting decisions, risks, and next actions.',
    updatedAt: 1700000003000,
    usageCount: 0,
  },
  {
    id: 'starter-compare-options',
    title: 'Compare pros and cons',
    category: 'Analysis',
    pinned: false,
    content: 'Compare {{optionA}} vs {{optionB}} across cost, complexity, performance, and trade-offs, then recommend when to pick each.',
    updatedAt: 1700000002000,
    usageCount: 0,
  },
  {
    id: 'starter-draft-email',
    title: 'Draft a clear message',
    category: 'Writing',
    pinned: false,
    content: 'Write a concise, polite message to {{recipient}} about {{subject}}. Keep the tone warm and include a clear next step.',
    updatedAt: 1700000001000,
    usageCount: 0,
  },
];

export function extractTemplateVariables(content = '') {
  const seen = new Set();
  const variables = [];
  const regex = /\{\{\s*([^{}]+?)\s*\}\}/g;
  let match;
  while ((match = regex.exec(content)) !== null) {
    const name = match[1].trim();
    if (name && !seen.has(name)) {
      seen.add(name);
      variables.push(name);
    }
  }
  return variables;
}

export function fillTemplateVariables(content = '', values = {}) {
  return content.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (full, rawName) => {
    const key = rawName.trim();
    const replacement = values[key];
    return typeof replacement === 'string' && replacement.trim() ? replacement.trim() : full;
  });
}

export function normalizeTemplate(item) {
  if (!item || typeof item !== 'object') return null;
  const title = typeof item.title === 'string' ? item.title.trim() : '';
  const content = typeof item.content === 'string' ? item.content.trim() : '';
  if (!title || !content) return null;
  return {
    id: typeof item.id === 'string' && item.id.trim() ? item.id : crypto.randomUUID(),
    title: title.slice(0, 80),
    category: PROMPT_CATEGORIES.includes(item.category) ? item.category : 'General',
    pinned: Boolean(item.pinned),
    content: content.slice(0, 4000),
    updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now(),
    usageCount: Number.isFinite(item.usageCount) ? Math.max(0, item.usageCount) : 0,
  };
}

export function sortPromptTemplates(list = []) {
  return [...list].sort(
    (a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.updatedAt - a.updatedAt,
  );
}

export function loadPromptLibrary() {
  if (typeof localStorage === 'undefined') return sortPromptTemplates(DEFAULT_TEMPLATES);
  try {
    const raw = localStorage.getItem(PROMPT_STORAGE_KEY);
    if (!raw) return sortPromptTemplates(DEFAULT_TEMPLATES);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return sortPromptTemplates(DEFAULT_TEMPLATES);
    const valid = parsed.map(normalizeTemplate).filter(Boolean);
    return sortPromptTemplates(valid);
  } catch {
    return sortPromptTemplates(DEFAULT_TEMPLATES);
  }
}

export function savePromptLibrary(templates) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PROMPT_STORAGE_KEY, JSON.stringify(templates));
  } catch {
    /* storage quota unavailable */
  }
}

export function restoreStarterTemplates(current = []) {
  const existingIds = new Set(current.map((item) => item.id));
  const missing = DEFAULT_TEMPLATES.filter((starter) => !existingIds.has(starter.id));
  return sortPromptTemplates([...current, ...missing]);
}
