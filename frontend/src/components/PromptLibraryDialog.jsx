import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FiArrowRight,
  FiBookmark,
  FiEdit2,
  FiPlus,
  FiSearch,
  FiStar,
  FiTrash2,
  FiX,
} from 'react-icons/fi';
import {
  PROMPT_CATEGORIES,
  extractTemplateVariables,
  fillTemplateVariables,
} from '../promptLibrary.js';

function renderPromptPreview(content) {
  const parts = content.split(/(\{\{\s*[^{}]+?\s*\}\})/g);
  return parts.map((part, index) => {
    if (/^\{\{\s*[^{}]+?\s*\}\}$/.test(part)) {
      return <mark key={index} className="prompt-var-chip">{part}</mark>;
    }
    return <span key={index}>{part}</span>;
  });
}

export default function PromptLibraryDialog({
  templates,
  initialDraft = null,
  initialFill = null,
  onUseTemplate,
  onAddTemplate,
  onUpdateTemplate,
  onDeleteTemplate,
  onTogglePin,
  onRestoreStarters,
  onClose,
}) {
  const dialog = useRef(null);
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [editing, setEditing] = useState(() =>
    initialDraft
      ? {
          id: null,
          title: initialDraft.title ?? '',
          category: initialDraft.category ?? 'General',
          content: initialDraft.content ?? '',
          pinned: false,
        }
      : null,
  );
  const [filling, setFilling] = useState(() => initialFill ?? null);
  const [varValues, setVarValues] = useState(() =>
    initialFill
      ? Object.fromEntries(extractTemplateVariables(initialFill.content).map((name) => [name, '']))
      : {},
  );
  const [formError, setFormError] = useState('');

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return templates.filter((item) => {
      if (category === 'Pinned' && !item.pinned) return false;
      if (category !== 'All' && category !== 'Pinned' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.content.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [templates, query, category]);

  const draftVariables = useMemo(
    () => (editing ? extractTemplateVariables(editing.content) : []),
    [editing],
  );

  const fillVariables = useMemo(
    () => (filling ? extractTemplateVariables(filling.content) : []),
    [filling],
  );

  const handleSaveForm = (event) => {
    event.preventDefault();
    const title = editing.title.trim();
    const content = editing.content.trim();
    if (!title) {
      setFormError('Give this prompt template a short title.');
      return;
    }
    if (!content) {
      setFormError('Enter the prompt template text.');
      return;
    }

    if (editing.id) {
      onUpdateTemplate(editing.id, {
        title,
        category: editing.category,
        content,
        pinned: editing.pinned,
      });
    } else {
      onAddTemplate({
        title,
        category: editing.category,
        content,
        pinned: editing.pinned,
      });
    }
    setEditing(null);
    setFormError('');
  };

  const handleSelectUse = (template) => {
    const vars = extractTemplateVariables(template.content);
    if (vars.length === 0) {
      onUseTemplate(template, template.content);
      return;
    }
    setFilling(template);
    setVarValues(Object.fromEntries(vars.map((name) => [name, ''])));
  };

  const handleApplyFilled = (event) => {
    event.preventDefault();
    if (!filling) return;
    const filled = fillTemplateVariables(filling.content, varValues);
    onUseTemplate(filling, filled);
  };

  return (
    <dialog
      ref={dialog}
      className="account-dialog prompt-library-dialog"
      aria-labelledby="prompt-library-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="study-header">
        <div className="study-heading">
          <span className="study-icon" aria-hidden="true"><FiBookmark /></span>
          <div>
            <h2 id="prompt-library-title">Prompt library</h2>
            <p>Save reusable prompt templates and insert them in one click.</p>
          </div>
        </div>
        <div className="prompt-header-actions">
          {!editing && !filling && (
            <button
              type="button"
              className="new-chat prompt-new-btn"
              onClick={() => {
                setFormError('');
                setEditing({ id: null, title: '', category: 'General', content: '', pinned: false });
              }}
            >
              <FiPlus aria-hidden="true" />
              <span>New template</span>
            </button>
          )}
          <button className="icon-btn" type="button" onClick={onClose} aria-label="Close prompt library">
            <FiX />
          </button>
        </div>
      </div>

      {editing ? (
        <form className="prompt-form" onSubmit={handleSaveForm}>
          <div className="prompt-form-row">
            <label>
              Template title
              <input
                autoFocus
                type="text"
                maxLength={80}
                placeholder="e.g. Explain this code"
                value={editing.title}
                onChange={(event) => setEditing({ ...editing, title: event.target.value })}
              />
            </label>
            <label>
              Category
              <select
                value={editing.category}
                onChange={(event) => setEditing({ ...editing, category: event.target.value })}
              >
                {PROMPT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </label>
          </div>

          <label>
            Prompt template
            <textarea
              rows={6}
              maxLength={4000}
              placeholder="Write your reusable prompt… Use {{topic}} or {{code}} for fillable placeholders."
              value={editing.content}
              onChange={(event) => setEditing({ ...editing, content: event.target.value })}
            />
            <small>
              Tip: wrap placeholders like <code>{'{{topic}}'}</code> or <code>{'{{code}}'}</code> to fill them in when inserting.
            </small>
          </label>

          {draftVariables.length > 0 && (
            <div className="prompt-detected-vars">
              <span>Detected placeholders:</span>
              {draftVariables.map((name) => (
                <code key={name}>{`{{${name}}}`}</code>
              ))}
            </div>
          )}

          <label className="prompt-pin-check">
            <input
              type="checkbox"
              checked={editing.pinned}
              onChange={(event) => setEditing({ ...editing, pinned: event.target.checked })}
            />
            <span>Pin template to the top of the library</span>
          </label>

          {formError && <p className="account-error" role="alert">{formError}</p>}

          <div className="settings-footer">
            <button
              type="button"
              className="copy-btn"
              onClick={() => {
                setEditing(null);
                setFormError('');
              }}
            >
              Cancel
            </button>
            <button type="submit" className="new-chat">
              {editing.id ? 'Save changes' : 'Save template'}
            </button>
          </div>
        </form>
      ) : filling ? (
        <form className="prompt-fill-form" onSubmit={handleApplyFilled}>
          <div className="prompt-fill-head">
            <strong>{filling.title}</strong>
            <span className="prompt-category-badge">{filling.category}</span>
          </div>

          <div className="prompt-fill-fields">
            {fillVariables.map((name, idx) => (
              <label key={name}>
                {name}
                <textarea
                  autoFocus={idx === 0}
                  rows={name.toLowerCase().includes('code') ? 4 : 2}
                  placeholder={`Enter ${name}…`}
                  value={varValues[name] ?? ''}
                  onChange={(event) =>
                    setVarValues((prev) => ({ ...prev, [name]: event.target.value }))
                  }
                />
              </label>
            ))}
          </div>

          <div className="prompt-fill-preview">
            <small>Preview</small>
            <pre>{fillTemplateVariables(filling.content, varValues)}</pre>
          </div>

          <div className="settings-footer">
            <button type="button" className="copy-btn" onClick={() => setFilling(null)}>
              Back
            </button>
            <div className="prompt-fill-actions">
              <button
                type="button"
                className="copy-btn"
                onClick={() => onUseTemplate(filling, filling.content)}
              >
                Insert raw template
              </button>
              <button type="submit" className="new-chat">
                <span>Insert into chat</span>
                <FiArrowRight aria-hidden="true" />
              </button>
            </div>
          </div>
        </form>
      ) : (
        <>
          <div className="prompt-toolbar">
            <label className="prompt-search">
              <FiSearch aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search templates…"
                aria-label="Search prompt templates"
              />
            </label>
            <div className="prompt-categories" role="tablist" aria-label="Filter by category">
              {['All', 'Pinned', ...PROMPT_CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={category === cat}
                  className={`prompt-cat-pill${category === cat ? ' active' : ''}`}
                  onClick={() => setCategory(cat)}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="prompt-empty">
              <p>No prompt templates match your filter.</p>
              {templates.length === 0 && (
                <button type="button" className="account-link" onClick={onRestoreStarters}>
                  Restore starter templates
                </button>
              )}
            </div>
          ) : (
            <ul className="prompt-list" aria-label="Saved prompt templates">
              {filtered.map((item) => {
                const vars = extractTemplateVariables(item.content);
                return (
                  <li key={item.id} className="prompt-card">
                    <div className="prompt-card-head">
                      <div className="prompt-card-title">
                        <button
                          type="button"
                          className={`icon-btn prompt-pin-btn${item.pinned ? ' pinned' : ''}`}
                          onClick={() => onTogglePin(item.id)}
                          aria-label={item.pinned ? `Unpin ${item.title}` : `Pin ${item.title}`}
                          title={item.pinned ? 'Pinned' : 'Pin template'}
                        >
                          <FiStar />
                        </button>
                        <strong>{item.title}</strong>
                        <span className="prompt-category-badge">{item.category}</span>
                      </div>
                      <div className="prompt-card-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => {
                            setFormError('');
                            setEditing({ ...item });
                          }}
                          aria-label={`Edit ${item.title}`}
                          title="Edit template"
                        >
                          <FiEdit2 />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          onClick={() => onDeleteTemplate(item.id)}
                          aria-label={`Delete ${item.title}`}
                          title="Delete template"
                        >
                          <FiTrash2 />
                        </button>
                        <button
                          type="button"
                          className="prompt-use-btn"
                          onClick={() => handleSelectUse(item)}
                        >
                          <span>Use</span>
                          <FiArrowRight aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    <p className="prompt-card-body">{renderPromptPreview(item.content)}</p>

                    {(vars.length > 0 || item.usageCount > 0) && (
                      <div className="prompt-card-meta">
                        {vars.length > 0 && (
                          <span>
                            {vars.length} {vars.length === 1 ? 'placeholder' : 'placeholders'}: {vars.map((v) => `{{${v}}}`).join(', ')}
                          </span>
                        )}
                        {item.usageCount > 0 && (
                          <span>Used {item.usageCount} {item.usageCount === 1 ? 'time' : 'times'}</span>
                        )}
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <div className="settings-footer prompt-footer">
            <button type="button" className="account-link" onClick={onRestoreStarters}>
              Restore starter templates
            </button>
            <small>{templates.length} {templates.length === 1 ? 'template' : 'templates'} saved in this browser</small>
          </div>
        </>
      )}
    </dialog>
  );
}
