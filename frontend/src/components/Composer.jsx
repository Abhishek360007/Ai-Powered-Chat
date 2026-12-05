import { useLayoutEffect, useRef, useState } from 'react';
import { FiArrowUp, FiFileText, FiPaperclip, FiSquare, FiX } from 'react-icons/fi';
import { extractDocument, summarizeDocument } from '../documentParser.js';

const MAX_LENGTH = 4000;

export default function Composer({
  onSend, onStop, streaming, text, setText, inputRef, attachments, setAttachments, contextDocuments = [],
}) {
  const fileInput = useRef(null);
  const [readingFiles, setReadingFiles] = useState(false);
  const [attachmentError, setAttachmentError] = useState('');

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [inputRef, text]);

  const submit = () => {
    const value = text.trim();
    if (!value || streaming) return;
    onSend(value, attachments);
    setText('');
    setAttachments([]);
  };

  const attachFiles = async (event) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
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

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  const visibleDocuments = attachments.length > 0 ? attachments : contextDocuments;

  return (
    <footer className="composer">
      <div className="composer-box">
        {(visibleDocuments.length > 0 || readingFiles) && (
          <div className="attachment-list" aria-label="Attached documents">
            {visibleDocuments.map((file, index) => (
              <span className="attachment-chip" key={file.id ?? `${file.name}-${index}`}>
                <FiFileText aria-hidden="true" />
                <span className="attachment-name" title={file.name}>{file.name}</span>
                <span className="attachment-meta">{summarizeDocument(file)}</span>
                {attachments.length > 0 && <button type="button" className="icon-btn attachment-remove"
                  aria-label={`Remove ${file.name}`}
                  onClick={() => setAttachments((current) => current.filter((item) => item.id !== file.id))}>
                  <FiX />
                </button>}
              </span>
            ))}
            {!attachments.length && contextDocuments.length > 0 && (
              <span className="attachment-reading">Using documents from this chat</span>
            )}
            {readingFiles && <span className="attachment-reading" role="status">Reading documents…</span>}
          </div>
        )}
        <textarea
          ref={inputRef}
          rows={1}
          value={text}
          maxLength={MAX_LENGTH}
          placeholder="Message Nova…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label="Message"
        />
        <div className="composer-toolbar">
          <button type="button" className="attach-btn" disabled={streaming || readingFiles || attachments.length >= 5}
            onClick={() => fileInput.current?.click()} aria-label="Attach TXT, Markdown, or PDF files"
            title="Attach TXT, Markdown, or PDF files">
            <FiPaperclip /><span>Attach PDF / text</span>
          </button>
          <input ref={fileInput} className="file-input" type="file" multiple
            accept=".txt,.md,.markdown,.pdf,text/plain,text/markdown,application/pdf"
            aria-label="Choose text, Markdown, or PDF documents" onChange={attachFiles} />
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
