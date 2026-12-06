import { useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { FiBookOpen, FiCheck, FiCopy, FiFileText } from 'react-icons/fi';
import { resolveMessageCitations } from '../documentParser.js';

export function CopyButton({ text, label = 'Copy' }) {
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
    <button type="button" className="copy-btn" onClick={copy} aria-label={label}>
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

export function useResolvedCitations(content, contextDocuments = [], pending = false) {
  return useMemo(
    () => resolveMessageCitations(content, contextDocuments, { pending }),
    [content, contextDocuments, pending],
  );
}
