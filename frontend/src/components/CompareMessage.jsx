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
  readOnly,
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
              {duration ? `${duration} · ` : ''}{words}w
            </span>
          )}
          {branch.pending && <span className="compare-stat">Streaming…</span>}
          {!branch.pending && branch.content && (
            <>
              <CopyButton text={copyContent} />
              {!readOnly && (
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
              )}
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

export default function CompareMessage({
  message,
  promptText,
  contextDocuments = [],
  onInspectDocument,
  onPreferBranch,
  onSaveAiSummary,
  settings,
  catalog,
  disabled,
  readOnly = false,
}) {
  const { comparison } = message;
  const [branchA, branchB] = comparison.branches;
  const [view, setView] = useState('side-by-side');
  const [onlyDiffs, setOnlyDiffs] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [summaryError, setSummaryError] = useState('');
  const summaryAbortRef = useRef(null);

  useEffect(() => () => summaryAbortRef.current?.abort(), []);

  const bothSettled = !branchA.pending && !branchB.pending && branchA.content && branchB.content;
  const metrics = useMemo(
    () => computeComparisonMetrics(branchA.content, branchB.content, branchA.durationMs, branchB.durationMs),
    [branchA.content, branchB.content, branchA.durationMs, branchB.durationMs],
  );
  const diff = useMemo(
    () => (view === 'diff' ? computeSplitDiff(branchA.content, branchB.content) : null),
    [view, branchA.content, branchB.content],
  );
  const visibleRows = useMemo(() => {
    if (!diff) return [];
    return onlyDiffs ? diff.rows.filter((row) => row.type !== 'same') : diff.rows;
  }, [diff, onlyDiffs]);

  const explainDifferences = async () => {
    if (summarizing || !bothSettled) return;
    summaryAbortRef.current?.abort();
    const controller = new AbortController();
    summaryAbortRef.current = controller;
    setSummarizing(true);
    setSummaryError('');
    let buffer = '';
    onSaveAiSummary?.('');

    const comparisonPrompt = `Compare the following two assistant answers to the user prompt below.
Highlight in 3-5 concise bullet points:
- Key points both answers agree on
- Important details, claims, or recommendations unique to Model A (${branchA.model}) vs Model B (${branchB.model})
- Any meaningful differences in depth, tone, or accuracy

User prompt: ${promptText || '(not provided)'}

--- Model A (${branchA.model}) ---
${branchA.content.slice(0, 6000)}

--- Model B (${branchB.model}) ---
${branchB.content.slice(0, 6000)}`;

    try {
      await streamChat({
        message: comparisonPrompt,
        conversationId: crypto.randomUUID(),
        history: [],
        settings: {
          ...settings,
          model: catalog?.models.includes(settings?.model) ? settings.model : null,
          temperature: 0.2,
          maxTokens: Math.max(settings?.maxTokens ?? 0, 768),
        },
        signal: controller.signal,
        onToken: (token) => {
          buffer += token;
          onSaveAiSummary?.(buffer);
        },
      });
    } catch (error) {
      if (error.name !== 'AbortError') {
        setSummaryError(error.message || 'Could not summarize differences.');
      }
    } finally {
      summaryAbortRef.current = null;
      setSummarizing(false);
    }
  };

  return (
    <div className="compare-panel">
      <div className="compare-toolbar">
        <div className="compare-tabs" role="tablist" aria-label="Comparison view">
          <button
            type="button"
            role="tab"
            aria-selected={view === 'side-by-side'}
            className={`compare-tab${view === 'side-by-side' ? ' active' : ''}`}
            onClick={() => setView('side-by-side')}
          >
            <FiColumns aria-hidden="true" />
            <span>Side by side</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={view === 'diff'}
            disabled={!branchA.content && !branchB.content}
            className={`compare-tab${view === 'diff' ? ' active' : ''}`}
            onClick={() => setView('diff')}
          >
            <FiGitCommit aria-hidden="true" />
            <span>Compare differences</span>
          </button>
        </div>

        {bothSettled && (
          <div className="compare-metrics">
            <span className="compare-metric-pill" title="Vocabulary overlap between the two answers">
              {metrics.similarityPct}% overlap
            </span>
            <span className="compare-metric-pill">
              A: {metrics.wordsA}w{formatDuration(metrics.durationMsA) ? ` · ${formatDuration(metrics.durationMsA)}` : ''}
            </span>
            <span className="compare-metric-pill">
              B: {metrics.wordsB}w{formatDuration(metrics.durationMsB) ? ` · ${formatDuration(metrics.durationMsB)}` : ''}
            </span>
            {!readOnly && (
              <button
                type="button"
                className="compare-explain-btn"
                disabled={summarizing}
                onClick={explainDifferences}
              >
                {comparison.aiSummary ? <FiRefreshCw aria-hidden="true" /> : <FiZap aria-hidden="true" />}
                <span>{summarizing ? 'Analyzing…' : comparison.aiSummary ? 'Re-analyze diffs' : 'Explain differences'}</span>
              </button>
            )}
          </div>
        )}
      </div>

      {view === 'side-by-side' ? (
        <div className="compare-grid">
          {comparison.branches.map((branch, index) => (
            <CompareBranchCard
              key={`${branch.model}-${index}`}
              branch={branch}
              index={index}
              isPreferred={comparison.preferredIndex === index}
              onPrefer={() => onPreferBranch?.(index)}
              contextDocuments={contextDocuments}
              onInspectDocument={onInspectDocument}
              disabled={disabled || branch.pending}
              readOnly={readOnly}
            />
          ))}
        </div>
      ) : (
        <div className="compare-diff-view">
          <div className="compare-diff-summary">
            <div className="compare-unique-terms">
              <div>
                <span className="compare-tag tag-a">Only in A</span>
                {metrics.uniqueTermsA.length > 0 ? (
                  metrics.uniqueTermsA.map((term) => <code key={term}>{term}</code>)
                ) : (
                  <small>No unique terms</small>
                )}
              </div>
              <div>
                <span className="compare-tag tag-b">Only in B</span>
                {metrics.uniqueTermsB.length > 0 ? (
                  metrics.uniqueTermsB.map((term) => <code key={term}>{term}</code>)
                ) : (
                  <small>No unique terms</small>
                )}
              </div>
            </div>

            <label className="compare-diff-filter">
              <input
                type="checkbox"
                checked={onlyDiffs}
                onChange={(event) => setOnlyDiffs(event.target.checked)}
              />
              <span>Differences only ({diff?.diffCount ?? 0} {diff?.diffCount === 1 ? 'line' : 'lines'})</span>
            </label>
          </div>

          {diff?.diffCount === 0 ? (
            <p className="compare-diff-identical">Both models produced identical text.</p>
          ) : (
            <div className="compare-diff-table" role="region" aria-label="Line-by-line comparison">
              <div className="compare-diff-header">
                <div><span className="compare-tag tag-a">A</span> {branchA.model}</div>
                <div><span className="compare-tag tag-b">B</span> {branchB.model}</div>
              </div>
              {visibleRows.length === 0 ? (
                <p className="compare-diff-identical">No differing lines to display.</p>
              ) : (
                visibleRows.map((row, idx) => (
                  <div key={idx} className={`compare-diff-row type-${row.type}`}>
                    <div className={`compare-diff-cell left ${row.type === 'removed' || row.type === 'changed' ? 'is-removed' : ''}`}>
                      <span className="diff-ln">{row.leftNumber ?? ''}</span>
                      <span className="diff-code">
                        {row.leftTokens ? renderTokens(row.leftTokens, 'diff-word-del') : (row.leftText || ' ')}
                      </span>
                    </div>
                    <div className={`compare-diff-cell right ${row.type === 'added' || row.type === 'changed' ? 'is-added' : ''}`}>
                      <span className="diff-ln">{row.rightNumber ?? ''}</span>
                      <span className="diff-code">
                        {row.rightTokens ? renderTokens(row.rightTokens, 'diff-word-add') : (row.rightText || ' ')}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}

      {(comparison.aiSummary || summarizing || summaryError) && (
        <section className="compare-ai-summary" aria-label="AI difference summary">
          <div className="compare-ai-summary-head">
            <FiZap aria-hidden="true" />
            <strong>Key differences summary</strong>
            {comparison.aiSummary && !summarizing && <CopyButton text={comparison.aiSummary} />}
          </div>
          {summaryError ? (
            <div className="error"><FiAlertTriangle /> {summaryError}</div>
          ) : (
            <MarkdownReply
              displayContent={comparison.aiSummary || ''}
              pending={summarizing}
              showSources={false}
            />
          )}
        </section>
      )}
    </div>
  );
}
