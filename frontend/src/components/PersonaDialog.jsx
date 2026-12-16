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
            <div className="persona-default-panel">
              <h3>{creatingNew ? 'New persona' : selectedPersona?.name}</h3>
              <p>{selectedPersona?.tagline || 'Custom workspace persona.'}</p>
            </div>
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
