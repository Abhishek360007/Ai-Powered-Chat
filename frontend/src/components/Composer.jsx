import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { FiArrowUp, FiBookmark, FiColumns, FiCpu, FiFileText, FiPaperclip, FiSquare, FiStar, FiX } from 'react-icons/fi';
import { extractDocument, summarizeDocument } from '../documentParser.js';
import CompareBar from './CompareBar.jsx';

const MAX_LENGTH = 4000;

const DOCUMENT_PROMPTS = [
  'Summarize the key points and cite each supporting page or section.',
  'What are the main recommendations or action items?',
  'List any important numbers, dates, or caveats.',
];

export default function Composer({
  onSend,
  onStop,
  streaming,
  text,
  setText,
  inputRef,
  attachments,
  setAttachments,
  contextDocuments = [],
  onInspectDocument,
  compareMode = false,
  onToggleCompare,
  availableModels = [],
  compareModels = ['', ''],
  onChangeCompareModels,
  compareTemps = [0.2, 0.8],
  onChangeCompareTemps,
  promptTemplates = [],
  onOpenPromptLibrary,
  onSaveDraftPrompt,
  onPickPromptTemplate,
  activePersona = null,
  onOpenPersonas,
}) {
  const fileInput = useRef(null);
  const [readingFiles, setReadingFiles] = useState(false);
  const [attachmentError, setAttachmentError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [slashDismissed, setSlashDismissed] = useState(false);
  const [slashIndex, setSlashIndex] = useState(0);

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [inputRef, text]);

  const slashQuery = !slashDismissed && text.startsWith('/') && !text.includes('\n')
    ? text.slice(1).trim().toLowerCase()
    : null;

  const slashMatches = useMemo(() => {
    if (slashQuery === null) return [];
    return promptTemplates
      .filter((item) =>
        !slashQuery ||
        item.title.toLowerCase().includes(slashQuery) ||
        item.category.toLowerCase().includes(slashQuery),
      )
      .slice(0, 6);
  }, [promptTemplates, slashQuery]);

  useEffect(() => {
    if (!text.startsWith('/')) setSlashDismissed(false);
    setSlashIndex(0);
  }, [text]);

  const submit = () => {
    const value = text.trim();
    if (!value || streaming) return;
    onSend(value, attachments);
    setText('');
    setAttachments([]);
  };

  const processFiles = async (fileList) => {
    const files = Array.from(fileList ?? []);
    if (!files.length) return;

    const availableSlots = 5 - attachments.length;
    if (files.length > availableSlots) {
      setAttachmentError('You can attach up to 5 documents per question.');
      return;
    }

    setAttachmentError('');
    setReadingFiles(true);
    const extracted = [];
    const errors = [];
    for (const file of files) {
      try {
        extracted.push(await extractDocument(file));
      } catch (error) {
        errors.push(error.message);
      }
    }
    setAttachments((current) => [...current, ...extracted]);
    setAttachmentError(errors.join(' '));
    setReadingFiles(false);
  };

  const attachFiles = async (event) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    await processFiles(files);
  };

  const onDragOver = (event) => {
    if (!event.dataTransfer?.types?.includes('Files')) return;
    event.preventDefault();
    if (!dragActive) setDragActive(true);
  };

  const onDragLeave = (event) => {
    if (event.currentTarget.contains(event.relatedTarget)) return;
    setDragActive(false);
  };

  const onDrop = (event) => {
    if (!event.dataTransfer?.files?.length) return;
    event.preventDefault();
    setDragActive(false);
    if (!streaming && !readingFiles) {
      void processFiles(event.dataTransfer.files);
    }
  };

  const selectSlashTemplate = (template) => {
    setSlashDismissed(false);
    onPickPromptTemplate?.(template);
  };

  const onKeyDown = (e) => {
    if (slashMatches.length > 0 && !e.nativeEvent.isComposing) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSlashIndex((idx) => (idx + 1) % slashMatches.length);
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSlashIndex((idx) => (idx - 1 + slashMatches.length) % slashMatches.length);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setSlashDismissed(true);
        return;
      }
      if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey) {
        e.preventDefault();
        selectSlashTemplate(slashMatches[slashIndex] ?? slashMatches[0]);
        return;
      }
    }

    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  const visibleDocuments = attachments.length > 0 ? attachments : contextDocuments;

  return (
    <footer className="composer">
      <div
        className={`composer-box${dragActive ? ' drag-active' : ''}`}
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
      >
        {compareMode && (
          <CompareBar
            models={availableModels}
            selectedModels={compareModels}
            onChangeModels={onChangeCompareModels}
            compareTemps={compareTemps}
            onChangeTemps={onChangeCompareTemps}
            disabled={streaming}
            onClose={() => onToggleCompare?.(false)}
          />
        )}

        {(visibleDocuments.length > 0 || readingFiles) && (
          <div className="attachment-list" aria-label="Attached documents">
            {visibleDocuments.map((file, index) => (
              <span className="attachment-chip" key={file.id ?? `${file.name}-${index}`}>
                <button
                  type="button"
                  className="attachment-chip-btn"
                  title={`Inspect pages and sections in ${file.name}`}
                  onClick={() => onInspectDocument?.(visibleDocuments, index, null)}
                >
                  <FiFileText aria-hidden="true" />
                  <span className="attachment-name">{file.name}</span>
                  <span className="attachment-meta">{summarizeDocument(file)}</span>
                </button>
                {attachments.length > 0 && (
                  <button
                    type="button"
                    className="icon-btn attachment-remove"
                    aria-label={`Remove ${file.name}`}
                    onClick={() => setAttachments((current) => current.filter((item) => item.id !== file.id))}
                  >
                    <FiX />
                  </button>
                )}
              </span>
            ))}
            {!attachments.length && contextDocuments.length > 0 && (
              <span className="attachment-reading">
                {activePersona?.documents?.length > 0
                  ? 'Using workspace knowledge docs · click to inspect'
                  : 'Using documents from this chat · click to inspect'}
              </span>
            )}
            {readingFiles && <span className="attachment-reading" role="status">Reading documents…</span>}
          </div>
        )}

        {attachments.length > 0 && !text.trim() && !streaming && (
          <div className="doc-quick-prompts" aria-label="Suggested document questions">
            {DOCUMENT_PROMPTS.map((prompt) => (
              <button
                key={prompt}
                type="button"
                className="doc-quick-prompt"
                onClick={() => {
                  setText(prompt);
                  inputRef.current?.focus();
                }}
              >
                {prompt}
              </button>
            ))}
          </div>
        )}

        {slashMatches.length > 0 && (
          <div className="prompt-slash-menu" role="listbox" aria-label="Prompt templates matching slash query">
            <div className="prompt-slash-head">
              <span>Prompt templates</span>
              <small>Enter to insert · Esc to close</small>
            </div>
            {slashMatches.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                role="option"
                aria-selected={idx === slashIndex}
                className={`prompt-slash-item${idx === slashIndex ? ' active' : ''}`}
                onClick={() => selectSlashTemplate(item)}
              >
                <span className="prompt-slash-title">
                  {item.pinned && <FiStar aria-hidden="true" />}
                  <strong>{item.title}</strong>
                </span>
                <span className="prompt-category-badge">{item.category}</span>
              </button>
            ))}
          </div>
        )}

        <textarea
          ref={inputRef}
          rows={1}
          value={text}
          maxLength={MAX_LENGTH}
          placeholder={
            compareMode
              ? 'Send one prompt to compare both models side by side…'
              : visibleDocuments.length > 0
                ? 'Ask a question about your attached documents…'
                : 'Message Nova, drop a file, or type / for prompts…'
          }
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label="Message"
        />
        <div className="composer-toolbar">
          <button
            type="button"
            className="attach-btn"
            disabled={streaming || readingFiles || attachments.length >= 5}
            onClick={() => fileInput.current?.click()}
            aria-label="Attach TXT, Markdown, or PDF files"
            title="Attach TXT, Markdown, or PDF files"
          >
            <FiPaperclip /><span>Attach</span>
          </button>
          <button
            type="button"
            className="attach-btn"
            disabled={streaming}
            onClick={() => onOpenPromptLibrary?.()}
            aria-label="Open prompt library"
            title="Browse and insert reusable prompt templates"
          >
            <FiBookmark /><span>Prompts</span>
          </button>
          <button
            type="button"
            className={`attach-btn compare-toggle-btn${compareMode ? ' active' : ''}`}
            disabled={streaming}
            aria-pressed={compareMode}
            onClick={() => onToggleCompare?.(!compareMode)}
            title="Send one prompt to two models and compare answers side by side"
          >
            <FiColumns /><span>Compare</span>
          </button>
          {activePersona && (
            <button
              type="button"
              className={`attach-btn persona-pill-btn${!activePersona.isDefault ? ' active' : ''}`}
              disabled={streaming}
              onClick={() => onOpenPersonas?.()}
              title={`Active persona: ${activePersona.name}${activePersona.documents?.length ? ` · ${activePersona.documents.length} knowledge doc(s)` : ''}`}
            >
              <FiCpu aria-hidden="true" />
              <span>{activePersona.name}</span>
            </button>
          )}
          {text.trim() && !streaming && !text.startsWith('/') && (
            <button
              type="button"
              className="attach-btn save-prompt-btn"
              onClick={() => onSaveDraftPrompt?.(text.trim())}
              title="Save current text as a reusable prompt template"
            >
              <span>Save</span>
            </button>
          )}
          <input
            ref={fileInput}
            className="file-input"
            type="file"
            multiple
            accept=".txt,.md,.markdown,.pdf,text/plain,text/markdown,application/pdf"
            aria-label="Choose text, Markdown, or PDF documents"
            onChange={attachFiles}
          />
          <span className="hint"><kbd>Enter</kbd> to send</span>
          {streaming ? (
            <button className="send-btn stop" onClick={onStop} aria-label="Stop generating" title="Stop generating">
              <FiSquare />
            </button>
          ) : (
            <button className="send-btn" onClick={submit} disabled={!text.trim()} aria-label="Send message" title="Send message">
              <FiArrowUp />
            </button>
          )}
        </div>
        {attachmentError && <p className="attachment-error" role="alert">{attachmentError}</p>}
      </div>
    </footer>
  );
}
