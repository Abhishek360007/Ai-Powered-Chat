import { useEffect, useRef } from 'react';
import { FiCpu, FiX } from 'react-icons/fi';

export const DEFAULT_SETTINGS = { model: '', temperature: null, maxTokens: null, systemPrompt: '' };
const LENGTHS = [
  { value: '', label: 'Model default' },
  { value: 768, label: 'Short · 768 tokens' },
  { value: 1536, label: 'Medium · 1,536 tokens' },
  { value: 3072, label: 'Long · 3,072 tokens' },
];

export default function ResponseSettings({
  catalog,
  settings,
  onChange,
  activePersona,
  onOpenPersonas,
  onClose,
  error,
  onRetry,
}) {
  const dialog = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  const temperature = settings.temperature ?? catalog?.defaultTemperature ?? 0.7;
  const promptLen = settings.systemPrompt?.length ?? 0;

  return (
    <dialog className="account-dialog settings-dialog" ref={dialog} aria-labelledby="settings-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}>
      <div className="account-heading">
        <h2 id="settings-title">Response settings</h2>
        <button className="icon-btn" type="button" aria-label="Close settings" onClick={onClose}><FiX /></button>
      </div>
      <p>Applies to new replies and regenerations in this browser.</p>

      {activePersona && (
        <div className="settings-persona-banner">
          <div className="settings-persona-info">
            <FiCpu aria-hidden="true" />
            <div>
              <strong>{activePersona.name}</strong>
              {activePersona.tagline && <small>{activePersona.tagline}</small>}
            </div>
          </div>
          {onOpenPersonas && (
            <button type="button" className="copy-btn settings-persona-switch" onClick={onOpenPersonas}>
              Manage personas
            </button>
          )}
        </div>
      )}

      <fieldset className="settings-fields" disabled={!catalog}>
        <label>Model
          <select value={catalog?.models.includes(settings.model) ? settings.model : ''} onChange={(event) =>
            onChange({ ...settings, model: event.target.value })}>
            <option value="">{catalog ? `${catalog.defaultModel} (server default)` : 'Loading models…'}</option>
            {catalog?.models.filter((model) => model !== catalog.defaultModel).map((model) =>
              <option key={model} value={model}>{model}</option>)}
          </select>
        </label>
        <label>
          <span className="settings-range-label">Temperature <output>{temperature.toFixed(1)}</output></span>
          <input type="range" min="0" max="2" step="0.1" value={temperature}
            onChange={(event) => onChange({ ...settings, temperature: Number(event.target.value) })} />
          <small>Lower for more predictable replies. Higher for more variety.</small>
        </label>
        <label>Response length
          <select value={settings.maxTokens ?? ''} onChange={(event) => onChange({
            ...settings, maxTokens: event.target.value ? Number(event.target.value) : null,
          })}>
            {LENGTHS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
          <small>A token limit caps generation. Some models also count reasoning tokens.</small>
        </label>
        <label htmlFor="settings-system-prompt">
          <span className="settings-range-label">
            System prompt <output>{promptLen} / 4000</output>
          </span>
          <textarea
            id="settings-system-prompt"
            className="settings-system-prompt"
            rows={3}
            maxLength={4000}
            value={settings.systemPrompt ?? ''}
            placeholder="Optional persona or workspace instructions (leave blank for server default)"
            onChange={(event) => onChange({ ...settings, systemPrompt: event.target.value })}
          />
          <small>Overrides the assistant system instructions for this workspace.</small>
        </label>
      </fieldset>
      {error && <p className="account-error" role="alert">{error} <button className="account-link" onClick={onRetry}>Try again</button></p>}
      <div className="settings-footer">
        <button className="account-link" onClick={() => onChange(DEFAULT_SETTINGS)}>Reset to defaults</button>
        <button className="new-chat" onClick={onClose}>Done</button>
      </div>
    </dialog>
  );
}
