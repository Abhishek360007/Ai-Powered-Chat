import { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import {
  FiAlertTriangle,
  FiBookOpen,
  FiCheck,
  FiCopy,
  FiEdit2,
  FiFileText,
  FiRefreshCw,
  FiUser,
} from 'react-icons/fi';
import { resolveMessageCitations, summarizeDocument } from '../documentParser.js';

function CopyButton({ text, label = 'Copy' }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* clipboard not available */
    }
  };
  return (
    <button className="copy-btn" onClick={copy} aria-label={label}>
      {copied ? <FiCheck /> : <FiCopy />}
      <span>{copied ? 'Copied' : label}</span>
    </button>
  );
}

function CodeBlock({ children, ...props }) {
  const code = children?.props?.children;
  const language = /language-(\w+)/.exec(children?.props?.className || '')?.[1];
  return (
    <div className="code-block">
      <div className="code-head">
        <span>{language || 'code'}</span>
        <CopyButton text={String(code ?? '').replace(/\n$/, '')} />
      </div>
      <pre {...props}>{children}</pre>
    </div>
  );
}

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function Message({
  message,
  onEdit,
  onRegenerate,
  disabled,
  canRegenerate,
  contextDocuments = [],
  onInspectDocument,
}) {
  const isUser = message.role === 'user';
  const [edit, setEdit] = useState(null);

  const { displayContent, copyContent, citations, inferredOnly } = useMemo(() => {
    if (isUser) {
      return {
        displayContent: message.content,
        copyContent: message.content,
        citations: [],
        inferredOnly: false,
      };
    }
    return resolveMessageCitations(message.content, contextDocuments, { pending: message.pending });
  }, [isUser, message.content, message.pending, contextDocuments]);

  const citationByKey = useMemo(
    () => new Map(citations.map((citation) => [citation.key, citation])),
    [citations],
  );

  const markdownComponents = useMemo(() => ({
    pre: CodeBlock,
    a: ({ href, children, ...props }) => {
      if (href?.startsWith('#cite-')) {
        const key = href.slice('#cite-'.length);
        const citation = citationByKey.get(key);
        if (citation) {
          return (
            <button
              type="button"
              className="citation-pill"
              title={`${citation.documentName} · ${citation.label} — View supporting passage`}
              onClick={() => onInspectDocument?.(contextDocuments, citation.docIndex, citation.ref)}
            >
              {children}
            </button>
          );
        }
      }
      return <a href={href} {...props} target="_blank" rel="noreferrer">{children}</a>;
    },
  }), [citationByKey, contextDocuments, onInspectDocument]);

  const submitEdit = (event) => {
    event.preventDefault();
    if (!disabled && edit.trim() && onEdit(edit.trim())) setEdit(null);
  };

  return (
    <article className={`message ${isUser ? 'user' : 'assistant'}`}>
      <div className="avatar" aria-hidden="true">
        {isUser ? <FiUser /> : <img src="/favicon.svg" alt="" />}
      </div>

      <div className="bubble-wrap">
        <div className="message-speaker">{isUser ? 'You' : 'Nova'}</div>
        <div className="bubble">
          {edit !== null ? (
            <form className="message-edit" onSubmit={submitEdit}>
              <textarea
                autoFocus
                aria-label="Edit prompt"
                maxLength={4000}
                rows={3}
                value={edit}
                onChange={(event) => setEdit(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setEdit(null);
                }}
              />
              <div className="message-edit-actions">
                <button className="copy-btn" type="button" onClick={() => setEdit(null)}>Cancel</button>
                <button className="new-chat" disabled={disabled || !edit.trim()}>Save and regenerate</button>
              </div>
            </form>
          ) : isUser ? (
            <p className="plain">{message.content}</p>
          ) : message.pending && !message.content ? (
            <span className="typing" aria-label="Nova is typing">
              <i />
              <i />
              <i />
            </span>
          ) : (
            <div className="markdown">
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
                {displayContent}
              </ReactMarkdown>
              {message.pending && <span className="cursor" />}
            </div>
          )}

          {isUser && message.documents?.length > 0 && (
            <ul className="message-documents" aria-label="Attached documents">
              {message.documents.map((document, index) => (
                <li key={document.id ?? `${document.name}-${index}`}>
                  <button
                    type="button"
                    className="message-doc-btn"
                    title={`Inspect pages and sections in ${document.name}`}
                    onClick={() => onInspectDocument?.(message.documents, index, null)}
                  >
                    <FiFileText aria-hidden="true" />
                    <span>{document.name}</span>
                    <small>{summarizeDocument(document)}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {!isUser && citations.length > 0 && edit === null && (
            <section
              className="sources-panel"
              aria-label={inferredOnly ? 'Related document sections' : 'Supporting pages and sections'}
            >
              <div className="sources-heading">
                <FiBookOpen aria-hidden="true" />
                <span>{inferredOnly ? 'Related document sections' : 'Supporting pages & sections'}</span>
                <span className="sources-count">{citations.length}</span>
              </div>
              <div className="sources-grid">
                {citations.map((citation) => (
                  <button
                    key={citation.key}
                    type="button"
                    className="source-card"
                    onClick={() => onInspectDocument?.(contextDocuments, citation.docIndex, citation.ref)}
                  >
                    <div className="source-card-head">
                      <span className="source-doc-name">
                        <FiFileText aria-hidden="true" />
                        <span>{citation.documentName}</span>
                      </span>
                      <span className="source-badge">{citation.label}</span>
                    </div>
                    {citation.title && !citation.label.includes(citation.title) && (
                      <div className="source-section-title">{citation.title}</div>
                    )}
                    {citation.startLine != null && citation.endLine != null &&
                      !citation.label.includes('Lines') && !citation.label.includes('Line ') && (
                      <div className="source-lines">Lines {citation.startLine}–{citation.endLine}</div>
                    )}
                    {citation.excerpt && <p className="source-excerpt">{citation.excerpt}</p>}
                  </button>
                ))}
              </div>
            </section>
          )}

          {message.error && (
            <div className="error">
              <FiAlertTriangle /> {message.error}
            </div>
          )}
          {message.stopped && <div className="note">Response stopped.</div>}
        </div>

        <div className="meta">
          <span>{formatTime(message.createdAt)}</span>
          {!isUser && !message.pending && message.content && <CopyButton text={copyContent} />}
          {isUser && edit === null && (
            <button className="copy-btn" disabled={disabled} onClick={() => setEdit(message.content)}>
              <FiEdit2 /><span>Edit</span>
            </button>
          )}
          {!isUser && canRegenerate && (
            <button className="copy-btn" disabled={disabled} onClick={onRegenerate}>
              <FiRefreshCw />
              <span>{message.error ? 'Retry' : 'Regenerate'}</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
