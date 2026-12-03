import { useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { FiAlertTriangle, FiCheck, FiCopy, FiEdit2, FiFileText, FiRefreshCw, FiUser } from 'react-icons/fi';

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

const markdownComponents = {
  pre: CodeBlock,
  a: (props) => <a {...props} target="_blank" rel="noreferrer" />,
};

function formatTime(ts) {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function Message({ message, onEdit, onRegenerate, disabled, canRegenerate }) {
  const isUser = message.role === 'user';
  const [edit, setEdit] = useState(null);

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
              <textarea autoFocus aria-label="Edit prompt" maxLength={4000} rows={3}
                value={edit} onChange={(event) => setEdit(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setEdit(null);
                }} />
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
                {message.content}
              </ReactMarkdown>
              {message.pending && <span className="cursor" />}
            </div>
          )}

          {isUser && message.documents?.length > 0 && (
            <ul className="message-documents" aria-label="Attached documents">
              {message.documents.map((document) => (
                <li key={document.id}><FiFileText aria-hidden="true" /><span>{document.name}</span></li>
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
          {!isUser && !message.pending && message.content && <CopyButton text={message.content} />}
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
