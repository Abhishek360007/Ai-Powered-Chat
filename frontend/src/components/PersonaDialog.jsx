import { useEffect, useRef, useState } from 'react';
import {
  FiCheck,
  FiCopy,
  FiCpu,
  FiFileText,
  FiPaperclip,
  FiPlus,
  FiRotateCcw,
  FiTrash2,
  FiX,
} from 'react-icons/fi';
import { extractDocument, summarizeDocument } from '../documentParser.js';
import {
  DEFAULT_PERSONA_ID,
  MAX_KNOWLEDGE_DOCS,
  MAX_PERSONA_SYSTEM_PROMPT,
} from '../personas.js';

const LENGTH_OPTIONS = [
  { value: '', label: 'Model default' },
  { value: 768, label: 'Short · 768 tokens' },
  { value: 1536, label: 'Medium · 1,536 tokens' },
  { value: 3072, label: 'Long · 3,072 tokens' },
];

function createEmptyDraft() {
  return {
    id: null,
    name: '',
    tagline: '',
    systemPrompt: '',
    model: '',
    temperature: null,
    maxTokens: null,
    documents: [],
  };
}

function toDraft(persona) {
  return {
    id: persona.id,
    name: persona.name,
    tagline: persona.tagline ?? '',
    systemPrompt: persona.systemPrompt ?? '',
    model: persona.model ?? '',
    temperature: persona.temperature ?? null,
    maxTokens: persona.maxTokens ?? null,
    documents: persona.documents ?? [],
  };
}

export default function PersonaDialog({
  personas,
  activePersonaId,
  catalog,
  onSelectPersona,
  onAddPersona,
  onUpdatePersona,
  onDeletePersona,
  onDuplicatePersona,
  onRestoreStarters,
  onInspectDocument,
  onClose,
}) {
  const dialog = useRef(null);
  const fileInput = useRef(null);
  const [selectedId, setSelectedId] = useState(activePersonaId || DEFAULT_PERSONA_ID);
  const [draft, setDraft] = useState(() => {
    const initial = personas.find((p) => p.id === (activePersonaId || DEFAULT_PERSONA_ID)) ?? personas[0];
    return initial ? toDraft(initial) : createEmptyDraft();
  });
  const [creatingNew, setCreatingNew] = useState(false);
  const [readingFiles, setReadingFiles] = useState(false);
  const [docError, setDocError] = useState('');
  const [formError, setFormError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  const selectedPersona = !creatingNew
    ? personas.find((p) => p.id === selectedId) ?? personas[0]
    : null;
  const isDefaultSelected = Boolean(selectedPersona?.isDefault) && !creatingNew;

  const openExisting = (persona) => {
    setCreatingNew(false);
    setSelectedId(persona.id);
    setDraft(toDraft(persona));
    setFormError('');
    setDocError('');
    setStatusMessage('');
  };

  const startNew = () => {
    setCreatingNew(true);
    setDraft(createEmptyDraft());
    setFormError('');
    setDocError('');
    setStatusMessage('');
  };

  const handleAttachDocs = async (event) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (!files.length) return;

    const currentDocs = draft.documents ?? [];
    if (files.length + currentDocs.length > MAX_KNOWLEDGE_DOCS) {
      setDocError(`Each persona can store up to ${MAX_KNOWLEDGE_DOCS} knowledge documents.`);
      return;
    }

    setDocError('');
    setReadingFiles(true);
    const extracted = [];
    const errors = [];
    for (const file of files) {
      try {
        extracted.push(await extractDocument(file));
      } catch (err) {
        errors.push(err.message);
      }
    }
    setDraft((prev) => ({
      ...prev,
      documents: [...(prev.documents ?? []), ...extracted].slice(0, MAX_KNOWLEDGE_DOCS),
    }));
    setDocError(errors.join(' '));
    setReadingFiles(false);
  };

  const handleSave = (activateAfterSave = false) => {
    const trimmedName = draft.name.trim();
    if (!trimmedName) {
      setFormError('Give this persona a clear workspace name.');
      return;
    }
    setFormError('');

    if (creatingNew || !selectedPersona) {
      const created = onAddPersona?.(draft);
      if (created) {
        setCreatingNew(false);
        setSelectedId(created.id);
        setDraft(toDraft(created));
        if (activateAfterSave) {
          onSelectPersona?.(created.id);
          onClose();
          return;
        }
        setStatusMessage(`Saved & activated "${created.name}".`);
      }
      return;
    }

    onUpdatePersona?.(selectedPersona.id, draft);
    if (activateAfterSave) {
      onSelectPersona?.(selectedPersona.id);
      onClose();
      return;
    }
    setStatusMessage(`Saved changes to "${trimmedName}".`);
  };

  const handleDuplicate = (persona) => {
    const copy = onDuplicatePersona?.(persona);
    if (copy) {
      openExisting(copy);
      setStatusMessage(`Created editable copy "${copy.name}".`);
    }
  };

  const handleDelete = (persona) => {
    onDeletePersona?.(persona.id);
    const fallback = personas.find((p) => p.id === DEFAULT_PERSONA_ID) ?? personas[0];
    if (fallback && fallback.id !== persona.id) {
      openExisting(fallback);
    } else {
      startNew();
    }
  };

  const temperatureDisplay = draft.temperature ?? catalog?.defaultTemperature ?? 0.7;

  return (
    <dialog
      ref={dialog}
      className="account-dialog persona-dialog"
      aria-labelledby="persona-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="study-header">
        <div className="study-heading">
          <span className="study-icon" aria-hidden="true"><FiCpu /></span>
          <div>
            <h2 id="persona-dialog-title">AI Personas &amp; Workspaces</h2>
            <p>Switch roles with custom instructions, model defaults, and persistent knowledge docs.</p>
          </div>
        </div>
        <div className="persona-header-actions">
          <button type="button" className="new-chat persona-new-btn" onClick={startNew}>
            <FiPlus aria-hidden="true" />
            <span>New persona</span>
          </button>
          <button className="icon-btn" type="button" aria-label="Close personas dialog" onClick={onClose}>
            <FiX />
          </button>
        </div>
      </div>

      <div className="persona-layout">
        <aside className="persona-list" aria-label="Saved personas">
          {personas.map((persona) => {
            const isSelected = !creatingNew && selectedPersona?.id === persona.id;
            const isActive = activePersonaId === persona.id;
            return (
              <div
                key={persona.id}
                className={`persona-card${isSelected ? ' selected' : ''}${isActive ? ' is-active' : ''}`}
              >
                <button
                  type="button"
                  className="persona-card-select"
                  onClick={() => openExisting(persona)}
                >
                  <div className="persona-card-top">
                    <strong>{persona.name}</strong>
                    {isActive && <span className="persona-active-badge">Active</span>}
                  </div>
                  {persona.tagline && <p className="persona-card-tagline">{persona.tagline}</p>}
                  <div className="persona-card-meta">
                    {persona.model && <span>{persona.model}</span>}
                    {persona.temperature != null && <span>Temp {persona.temperature.toFixed(1)}</span>}
                    {persona.documents?.length > 0 && (
                      <span>
                        {persona.documents.length} {persona.documents.length === 1 ? 'doc' : 'docs'}
                      </span>
                    )}
                  </div>
                </button>
                {!isActive && (
                  <button
                    type="button"
                    className="copy-btn persona-use-btn"
                    onClick={() => {
                      onSelectPersona?.(persona.id);
                      onClose();
                    }}
                  >
                    <FiCheck aria-hidden="true" />
                    <span>Activate</span>
                  </button>
                )}
              </div>
            );
          })}
        </aside>

        <section className="persona-editor" aria-label="Persona configuration">
          {isDefaultSelected ? (
            <div className="persona-default-panel">
              <h3>Default Nova</h3>
              <p>
                Uses your server default model, temperature, and system instructions with no persistent
                knowledge documents attached.
              </p>
              <div className="persona-default-actions">
                {activePersonaId !== selectedPersona.id && (
                  <button
                    type="button"
                    className="new-chat"
                    onClick={() => {
                      onSelectPersona?.(selectedPersona.id);
                      onClose();
                    }}
                  >
                    Switch to Default Nova
                  </button>
                )}
                <button
                  type="button"
                  className="copy-btn"
                  onClick={() => handleDuplicate(selectedPersona)}
                >
                  <FiCopy aria-hidden="true" />
                  <span>Duplicate to customize</span>
                </button>
              </div>
            </div>
          ) : (
            <form
              className="persona-form"
              onSubmit={(event) => {
                event.preventDefault();
                handleSave(false);
              }}
            >
              <div className="persona-form-row">
                <label>
                  Persona name
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={draft.name}
                    placeholder="e.g. API Security Architect"
                    onChange={(event) => setDraft({ ...draft, name: event.target.value })}
                  />
                </label>
                <label>
                  Short role / tagline
                  <input
                    type="text"
                    maxLength={120}
                    value={draft.tagline}
                    placeholder="e.g. Audits Spring auth & SQL safety"
                    onChange={(event) => setDraft({ ...draft, tagline: event.target.value })}
                  />
                </label>
              </div>

              <label htmlFor="persona-system-prompt">
                <span className="settings-range-label">
                  System prompt <output>{draft.systemPrompt.length} / {MAX_PERSONA_SYSTEM_PROMPT}</output>
                </span>
                <textarea
                  id="persona-system-prompt"
                  rows={4}
                  maxLength={MAX_PERSONA_SYSTEM_PROMPT}
                  value={draft.systemPrompt}
                  placeholder="Describe expertise, tone, output structure, and constraints for this workspace…"
                  onChange={(event) => setDraft({ ...draft, systemPrompt: event.target.value })}
                />
              </label>

              <div className="persona-form-row">
                <label>
                  Preferred model
                  <select
                    value={catalog?.models.includes(draft.model) ? draft.model : ''}
                    onChange={(event) => setDraft({ ...draft, model: event.target.value })}
                  >
                    <option value="">
                      {catalog ? `${catalog.defaultModel} (server default)` : 'Server default'}
                    </option>
                    {catalog?.models
                      .filter((model) => model !== catalog.defaultModel)
                      .map((model) => (
                        <option key={model} value={model}>{model}</option>
                      ))}
                  </select>
                </label>
                <label>
                  Response length
                  <select
                    value={draft.maxTokens ?? ''}
                    onChange={(event) =>
                      setDraft({
                        ...draft,
                        maxTokens: event.target.value ? Number(event.target.value) : null,
                      })
                    }
                  >
                    {LENGTH_OPTIONS.map(({ value, label }) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
              </div>

              <label>
                <span className="settings-range-label">
                  Temperature
                  <output>
                    {draft.temperature == null ? `Server default (${temperatureDisplay.toFixed(1)})` : draft.temperature.toFixed(1)}
                  </output>
                </span>
                <div className="persona-temp-row">
                  <input
                    type="range"
                    min="0"
                    max="2"
                    step="0.1"
                    value={temperatureDisplay}
                    onChange={(event) => setDraft({ ...draft, temperature: Number(event.target.value) })}
                  />
                  {draft.temperature != null && (
                    <button
                      type="button"
                      className="copy-btn"
                      onClick={() => setDraft({ ...draft, temperature: null })}
                    >
                      Use default
                    </button>
                  )}
                </div>
              </label>

              <div className="persona-docs-block">
                <div className="persona-docs-head">
                  <div>
                    <strong>Default knowledge docs</strong>
                    <small>Automatically included as reference context when this workspace is active.</small>
                  </div>
                  <button
                    type="button"
                    className="copy-btn"
                    disabled={readingFiles || (draft.documents?.length ?? 0) >= MAX_KNOWLEDGE_DOCS}
                    onClick={() => fileInput.current?.click()}
                  >
                    <FiPaperclip aria-hidden="true" />
                    <span>{readingFiles ? 'Reading…' : 'Attach doc'}</span>
                  </button>
                  <input
                    ref={fileInput}
                    hidden
                    type="file"
                    multiple
                    accept=".txt,.md,.markdown,.pdf,text/plain,text/markdown,application/pdf"
                    aria-label="Attach default knowledge documents to persona"
                    onChange={handleAttachDocs}
                  />
                </div>

                {draft.documents?.length > 0 ? (
                  <ul className="persona-doc-list" aria-label="Persona knowledge documents">
                    {draft.documents.map((doc, idx) => (
                      <li key={doc.id ?? `${doc.name}-${idx}`} className="persona-doc-chip">
                        <button
                          type="button"
                          className="attachment-inspect"
                          onClick={() => onInspectDocument?.(draft.documents, idx, null)}
                        >
                          <FiFileText aria-hidden="true" />
                          <span>{doc.name}</span>
                          <small>{summarizeDocument(doc)}</small>
                        </button>
                        <button
                          type="button"
                          className="attachment-remove"
                          aria-label={`Remove ${doc.name}`}
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              documents: prev.documents.filter((_, i) => i !== idx),
                            }))
                          }
                        >
                          <FiX />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="persona-docs-empty">No persistent knowledge docs attached yet.</p>
                )}
                {docError && <p className="attachment-error" role="alert">{docError}</p>}
              </div>

              {formError && <p className="account-error" role="alert">{formError}</p>}
              {statusMessage && <p className="persona-status" role="status">{statusMessage}</p>}

              <div className="persona-editor-actions">
                {selectedPersona && !creatingNew && (
                  <>
                    <button
                      type="button"
                      className="copy-btn"
                      onClick={() => handleDuplicate(selectedPersona)}
                    >
                      <FiCopy aria-hidden="true" />
                      <span>Duplicate</span>
                    </button>
                    <button
                      type="button"
                      className="copy-btn persona-delete-btn"
                      onClick={() => handleDelete(selectedPersona)}
                    >
                      <FiTrash2 aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </>
                )}
                <div className="persona-save-group">
                  <button type="submit" className="copy-btn">
                    {creatingNew ? 'Create persona' : 'Save changes'}
                  </button>
                  <button
                    type="button"
                    className="new-chat"
                    onClick={() => handleSave(true)}
                  >
                    {creatingNew ? 'Create & activate' : 'Save & activate'}
                  </button>
                </div>
              </div>
            </form>
          )}
        </section>
      </div>

      <div className="settings-footer">
        <button
          type="button"
          className="account-link"
          onClick={() => {
            onRestoreStarters?.();
            setStatusMessage('Starter personas restored.');
          }}
        >
          <FiRotateCcw aria-hidden="true" /> Restore built-in starters
        </button>
        <button type="button" className="new-chat" onClick={onClose}>Done</button>
      </div>
    </dialog>
  );
}
