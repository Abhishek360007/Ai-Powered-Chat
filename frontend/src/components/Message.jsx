import { useState } from 'react';
import { FiAlertTriangle, FiBookmark, FiEdit2, FiFileText, FiRefreshCw, FiSearch, FiUser } from 'react-icons/fi';
import { summarizeDocument } from '../documentParser.js';
import CompareMessage from './CompareMessage.jsx';
import { CopyButton, MarkdownReply, useResolvedCitations } from './MarkdownContent.jsx';

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function Message({
  message,
  promptText,
  onEdit,
  onRegenerate,
  disabled,
  readOnly = false,
  canRegenerate,
  contextDocuments = [],
  onInspectDocument,
  onPreferBranch,
  onSaveAiSummary,
  onSavePrompt,
  settings,
  catalog,
}) {
  const isUser = message.role === 'user';
  const isComparison = !isUser && Boolean(message.comparison);
  const [edit, setEdit] = useState(null);

  const { displayContent, copyContent, citations, inferredOnly } = useResolvedCitations(
    isUser || isComparison ? '' : message.content,
    contextDocuments,
    message.pending,
  );

  const submitEdit = (event) => {
    event.preventDefault();
    if (!disabled && edit.trim() && onEdit(edit.trim())) setEdit(null);
  };

  return (
    <article className={`message ${isUser ? 'user' : 'assistant'}${isComparison ? ' is-comparison' : ''}`}>
      <div className="avatar" aria-hidden="true">
        {isUser ? <FiUser /> : <img src="/favicon.svg" alt="" />}
      </div>

      <div className="bubble-wrap">
        <div className="message-speaker">{isUser ? 'You' : 'Nova'}</div>
        <div className="bubble">
          {!isUser && message.retrieval?.filtered && (
            <div className="rag-retrieval-badge">
              <FiSearch aria-hidden="true" />
              <span>
                RAG · Searched {message.retrieval.totalSections} sections → top {message.retrieval.selectedCount}
              </span>
            </div>
          )}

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
          ) : isComparison ? (
            <CompareMessage
              message={message}
              promptText={promptText}
              contextDocuments={contextDocuments}
              onInspectDocument={onInspectDocument}
              onPreferBranch={onPreferBranch}
              onSaveAiSummary={onSaveAiSummary}
              settings={settings}
              catalog={catalog}
              disabled={disabled}
              readOnly={readOnly}
            />
          ) : message.pending && !message.content ? (
            <span className="typing" aria-label="Nova is typing">
              <i />
              <i />
              <i />
            </span>
          ) : (
            <MarkdownReply
              displayContent={displayContent}
              citations={citations}
              inferredOnly={inferredOnly}
              pending={message.pending}
              contextDocuments={contextDocuments}
              onInspectDocument={onInspectDocument}
            />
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

          {message.error && (
            <div className="error">
              <FiAlertTriangle /> {message.error}
            </div>
          )}
          {message.stopped && <div className="note">Response stopped.</div>}
        </div>

        <div className="meta">
          <span>{formatTime(message.createdAt)}</span>
          {!isUser && !isComparison && !message.pending && message.content && <CopyButton text={copyContent} />}
          {isUser && !readOnly && edit === null && (
            <>
              <button className="copy-btn" disabled={disabled} onClick={() => setEdit(message.content)}>
                <FiEdit2 /><span>Edit</span>
              </button>
              <button
                className="copy-btn"
                disabled={disabled}
                onClick={() => onSavePrompt?.(message.content)}
                title="Save this prompt as a reusable template"
              >
                <FiBookmark /><span>Save prompt</span>
              </button>
            </>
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
