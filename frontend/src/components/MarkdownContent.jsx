import { createContext, useContext, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { FiBookOpen, FiCheck, FiCopy, FiFileText } from 'react-icons/fi';
import { resolveMessageCitations } from '../documentParser.js';
import { getPreviewKind } from '../codePreview.js';
import CodeCanvasBlock from './CodeCanvasPreview.jsx';

const StreamPendingContext = createContext(false);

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
  const pending = useContext(StreamPendingContext);
  const rawCode = String(children?.props?.children ?? '').replace(/\n$/, '');
  const language = /language-([\w-]+)/.exec(children?.props?.className || '')?.[1] ?? '';
  const previewKind = getPreviewKind(language);

  if (previewKind) {
    return (
      <CodeCanvasBlock
        kind={previewKind}
        language={language}
        code={rawCode}
        pending={pending}
        copyAction={<CopyButton text={rawCode} />}
        preProps={props}
      >
        {children}
      </CodeCanvasBlock>
    );
  }

  return (
    <div className="code-block">
      <div className="code-head">
        <span>{language || 'code'}</span>
        <CopyButton text={rawCode} />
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

export function MarkdownReply({
  displayContent,
  citations = [],
  inferredOnly = false,
  pending = false,
  contextDocuments = [],
  onInspectDocument,
  showSources = true,
}) {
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

  return (
    <>
      <div className="markdown">
        <StreamPendingContext.Provider value={pending}>
          <ReactMarkdown remarkPlugins={[remarkGfm]} components={markdownComponents}>
            {displayContent}
          </ReactMarkdown>
        </StreamPendingContext.Provider>
        {pending && <span className="cursor" />}
      </div>

      {showSources && citations.length > 0 && (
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
    </>
  );
}
