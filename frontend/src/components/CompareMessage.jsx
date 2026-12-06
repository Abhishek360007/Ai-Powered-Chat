import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FiAlertTriangle,
  FiCheck,
  FiColumns,
  FiGitCommit,
  FiRefreshCw,
  FiZap,
} from 'react-icons/fi';
import { streamChat } from '../api.js';
import {
  computeComparisonMetrics,
  computeSplitDiff,
  countWords,
  formatDuration,
} from '../compareDiff.js';
import { CopyButton, MarkdownReply, useResolvedCitations } from './MarkdownContent.jsx';

function renderTokens(tokens, className) {
  return tokens.map((token, idx) =>
    token.changed ? (
      <mark key={idx} className={className}>{token.text}</mark>
    ) : (
      <span key={idx}>{token.text}</span>
    ),
  );
}

function CompareBranchCard({
  branch,
  index,
  isPreferred,
  onPrefer,
  contextDocuments,
  onInspectDocument,
  disabled,
}) {
  const label = index === 0 ? 'A' : 'B';
  const { displayContent, copyContent, citations, inferredOnly } = useResolvedCitations(
    branch.content,
    contextDocuments,
    branch.pending,
  );
  const words = countWords(branch.content);
  const duration = formatDuration(branch.durationMs);

  return (
    <section
      className={`compare-card${isPreferred ? ' is-preferred' : ''}`}
      aria-label={`Model ${label}: ${branch.model}`}
    >
      <header className="compare-card-head">
        <div className="compare-card-identity">
          <span className={`compare-tag ${index === 0 ? 'tag-a' : 'tag-b'}`}>{label}</span>
          <strong className="compare-model-name" title={branch.model}>{branch.model}</strong>
          {branch.temperatureOverride != null && (
            <span className="compare-temp-badge">t={branch.temperatureOverride}</span>
          )}
        </div>
        <div className="compare-card-actions">
          {!branch.pending && branch.content && (
            <span className="compare-stat">
              {duration ? `${duration} Â· ` : ''}{words}w
            </span>
          )}
          {branch.pending && <span className="compare-stat">Streamingâ€¦</span>}
          {!branch.pending && branch.content && (
            <>
              <CopyButton text={copyContent} />
              <button
                type="button"
                className={`compare-prefer-btn${isPreferred ? ' active' : ''}`}
                disabled={disabled}
                onClick={onPrefer}
                title="Use this answer as conversation context for follow-up questions"
              >
                {isPreferred && <FiCheck aria-hidden="true" />}
                <span>{isPreferred ? 'Primary' : 'Use answer'}</span>
              </button>
            </>
          )}
        </div>
      </header>

      <div className="compare-card-body">
        {branch.pending && !branch.content ? (
          <span className="typing" aria-label={`${branch.model} is typing`}>
            <i />
            <i />
            <i />
          </span>
        ) : branch.content ? (
          <MarkdownReply
            displayContent={displayContent}
            citations={citations}
            inferredOnly={inferredOnly}
            pending={branch.pending}
            contextDocuments={contextDocuments}
            onInspectDocument={onInspectDocument}
          />
        ) : null}

        {branch.error && (
          <div className="error">
            <FiAlertTriangle /> {branch.error}
          </div>
        )}
        {branch.stopped && <div className="note">Response stopped.</div>}
      </div>
    </section>
  );
}
