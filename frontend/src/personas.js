export const PERSONAS_STORAGE_KEY = 'nova.personas.v1';
export const ACTIVE_PERSONA_STORAGE_KEY = 'nova.active-persona';
export const DEFAULT_PERSONA_ID = 'default';
export const MAX_PERSONA_SYSTEM_PROMPT = 4000;
export const MAX_KNOWLEDGE_DOCS = 5;

export const STARTER_PERSONAS = [
  {
    id: DEFAULT_PERSONA_ID,
    name: 'Default Nova',
    tagline: 'Balanced workspace using server defaults',
    systemPrompt: '',
    model: '',
    temperature: null,
    maxTokens: null,
    documents: [],
    isDefault: true,
    updatedAt: 0,
  },
  {
    id: 'spring-reviewer',
    name: 'Spring Boot Code Reviewer',
    tagline: 'Audits Java APIs, validation, security & tests',
    systemPrompt:
      'You are a senior Java 25 and Spring Boot code reviewer. Prioritize correctness, input validation, auth/cookie safety, clean concurrency, and concise actionable fixes backed by targeted unit or MockMvc tests.',
    model: '',
    temperature: 0.2,
    maxTokens: 1536,
    documents: [],
    isStarter: true,
    updatedAt: 0,
  },
  {
    id: 'interview-coach',
    name: 'Interview Coach',
    tagline: 'Guides coding, SQL & system-design practice',
    systemPrompt:
      'You are a practical technical interview coach. Give brief hints before revealing full solutions, challenge edge cases and time/space tradeoffs, and ask one focused follow-up question after each step.',
    model: '',
    temperature: 0.5,
    maxTokens: null,
    documents: [],
    isStarter: true,
    updatedAt: 0,
  },
  {
    id: 'strict-editor',
    name: 'Strict Editor',
    tagline: 'Cuts filler for crisp, active executive writing',
    systemPrompt:
      'You are a strict editor. Eliminate redundancy, prefer active voice and concrete phrasing, preserve technical accuracy, and briefly note the highest-impact clarity improvements.',
    model: '',
    temperature: 0.2,
    maxTokens: 768,
    documents: [],
    isStarter: true,
    updatedAt: 0,
  },
];

function normalizeDocumentList(documents) {
  if (!Array.isArray(documents)) return [];
  return documents
    .filter((doc) => doc && typeof doc.name === 'string' && typeof doc.content === 'string' && doc.content.trim())
    .slice(0, MAX_KNOWLEDGE_DOCS)
    .map((doc) => ({
      id: doc.id ?? `${doc.name}-${doc.size ?? doc.content.length}`,
      name: doc.name.slice(0, 255),
      kind: doc.kind ?? 'text',
      size: Number.isFinite(doc.size) ? doc.size : doc.content.length,
      pageCount: doc.pageCount ?? null,
      sections: Array.isArray(doc.sections) ? doc.sections : [],
      content: doc.content,
    }));
}

export function normalizePersona(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, 80) : '';
  if (!name) return null;

  const isDefault = raw.id === DEFAULT_PERSONA_ID || Boolean(raw.isDefault);
  const id = typeof raw.id === 'string' && raw.id.trim()
    ? raw.id.trim()
    : (isDefault ? DEFAULT_PERSONA_ID : `persona-${crypto.randomUUID()}`);

  const tempNum = raw.temperature === '' || raw.temperature == null ? null : Number(raw.temperature);
  const temperature = tempNum !== null && Number.isFinite(tempNum)
    ? Math.min(2, Math.max(0, Math.round(tempNum * 10) / 10))
    : null;

  const tokNum = raw.maxTokens === '' || raw.maxTokens == null ? null : Number(raw.maxTokens);
  const maxTokens = tokNum !== null && Number.isInteger(tokNum) && tokNum >= 1 && tokNum <= 4096
    ? tokNum
    : null;

  const systemPrompt = typeof raw.systemPrompt === 'string'
    ? raw.systemPrompt.slice(0, MAX_PERSONA_SYSTEM_PROMPT)
    : '';

  return {
    id,
    name,
    tagline: typeof raw.tagline === 'string' ? raw.tagline.trim().slice(0, 120) : '',
    systemPrompt,
    model: typeof raw.model === 'string' ? raw.model.trim().slice(0, 200) : '',
    temperature,
    maxTokens,
    documents: normalizeDocumentList(raw.documents),
    isDefault,
    isStarter: Boolean(raw.isStarter),
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : Date.now(),
  };
}

export function sortPersonas(personas = []) {
  return [...personas].sort((a, b) => {
    if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
    if (Boolean(a.isStarter) !== Boolean(b.isStarter)) return a.isStarter ? -1 : 1;
    return (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
  });
}

export function loadPersonas() {
  try {
    const raw = localStorage.getItem(PERSONAS_STORAGE_KEY);
    if (!raw) return sortPersonas(STARTER_PERSONAS);
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return sortPersonas(STARTER_PERSONAS);
    }
    const normalized = parsed.map(normalizePersona).filter(Boolean);
    if (!normalized.some((p) => p.id === DEFAULT_PERSONA_ID)) {
      normalized.unshift(STARTER_PERSONAS[0]);
    }
    return sortPersonas(normalized);
  } catch {
    return sortPersonas(STARTER_PERSONAS);
  }
}

export function savePersonas(personas) {
  try {
    localStorage.setItem(PERSONAS_STORAGE_KEY, JSON.stringify(personas));
  } catch {
    /* ignore storage quota errors on large attached knowledge documents */
  }
}

export function loadActivePersonaId() {
  try {
    return localStorage.getItem(ACTIVE_PERSONA_STORAGE_KEY) || DEFAULT_PERSONA_ID;
  } catch {
    return DEFAULT_PERSONA_ID;
  }
}

export function saveActivePersonaId(id) {
  try {
    localStorage.setItem(ACTIVE_PERSONA_STORAGE_KEY, id || DEFAULT_PERSONA_ID);
  } catch {
    /* ignore */
  }
}

export function restoreStarterPersonas(existing = []) {
  const byId = new Map(existing.map((item) => [item.id, item]));
  for (const starter of STARTER_PERSONAS) {
    if (!byId.has(starter.id)) {
      byId.set(starter.id, starter);
    }
  }
  return sortPersonas([...byId.values()]);
}

export function mergePersonaDocuments(personaDocs = [], messageDocs = [], maxDocs = MAX_KNOWLEDGE_DOCS) {
  const base = Array.isArray(personaDocs) ? personaDocs : [];
  const attached = Array.isArray(messageDocs) ? messageDocs : [];
  if (!base.length && !attached.length) return [];

  const merged = [];
  const seenNames = new Set();
  for (const doc of [...attached, ...base]) {
    if (!doc?.name || seenNames.has(doc.name)) continue;
    seenNames.add(doc.name);
    merged.push(doc);
    if (merged.length >= maxDocs) break;
  }
  return merged;
}
