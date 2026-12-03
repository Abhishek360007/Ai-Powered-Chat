import { useLayoutEffect, useRef, useState } from 'react';
import { FiArrowUp, FiFileText, FiPaperclip, FiSquare, FiX } from 'react-icons/fi';
import pdfjsWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

const MAX_LENGTH = 4000;
const MAX_FILE_SIZE = 10 * 1024 * 1024;
const MAX_DOCUMENT_CHARACTERS = 20000;
const MAX_PDF_PAGES = 50;

async function extractDocument(file) {
  const extension = file.name.split('.').pop()?.toLocaleLowerCase();
  if (!['txt', 'md', 'markdown', 'pdf'].includes(extension)) {
    throw new Error('Choose a TXT, Markdown, or PDF file.');
  }
  if (file.size > MAX_FILE_SIZE) {
    throw new Error(`${file.name} is larger than the 10 MB limit.`);
  }

  let content;
  if (extension === 'pdf') {
    const pdfjs = await import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = pdfjsWorkerUrl;
    const loadingTask = pdfjs.getDocument({ data: await file.arrayBuffer() });
    try {
      const pdf = await loadingTask.promise;
      if (pdf.numPages > MAX_PDF_PAGES) {
        throw new Error(`${file.name} has more than the 50-page limit.`);
      }
      const pages = [];
      for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber += 1) {
        const page = await pdf.getPage(pageNumber);
        const text = await page.getTextContent();
        pages.push(text.items.map((item) => `${item.str}${item.hasEOL ? '\n' : ' '}`).join('').trim());
      }
      content = pages.join('\n\n');
    } finally {
      await loadingTask.destroy();
    }
  } else {
    content = await file.text();
  }

  if (!content.trim()) {
    throw new Error(`${file.name} does not contain readable text.`);
  }
  if (content.length > MAX_DOCUMENT_CHARACTERS) {
    throw new Error(`${file.name} has more than the 20,000-character limit.`);
  }
  return { id: crypto.randomUUID(), name: file.name, size: file.size, content };
}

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

  return (
    <footer className="composer">
      <div className="composer-box">
        {(attachments.length > 0 || contextDocuments.length > 0 || readingFiles) && (
          <div className="attachment-list" aria-label="Attached documents">
            {(attachments.length > 0 ? attachments : contextDocuments).map((file) => (
              <span className="attachment-chip" key={file.id}>
                <FiFileText aria-hidden="true" />
                <span title={file.name}>{file.name}</span>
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
            <FiPaperclip /><span>Attach files</span>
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
