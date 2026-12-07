import { useEffect, useMemo, useRef, useState } from 'react';
import {
  FiAlertTriangle,
  FiCheck,
  FiCopy,
  FiEye,
  FiEyeOff,
  FiExternalLink,
  FiFileText,
  FiLock,
  FiRefreshCw,
  FiShare2,
  FiShield,
  FiSlash,
  FiX,
} from 'react-icons/fi';
import { createShareLink, revokeShareLink, updateShareLink } from '../api.js';
import { analyzeConversationPrivacy, buildSharePayload, shareUrl } from '../sharePrivacy.js';

function snippet(text, max = 96) {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim();
  if (!clean) return '(empty)';
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
}

export default function ShareDialog({ conversation, onSaveShare, onClose }) {
  const dialog = useRef(null);
  const activeShare = conversation.share ?? null;
  const [redactSecrets, setRedactSecrets] = useState(activeShare?.redactSecrets ?? true);
  const [hideDocuments, setHideDocuments] = useState(activeShare?.hideDocuments ?? false);
  const [hiddenIds, setHiddenIds] = useState(() => new Set(activeShare?.hiddenIds ?? []));
  const [showPreview, setShowPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  const eligibleMessages = useMemo(
    () => (conversation.messages ?? []).filter((m) => !m.pending),
    [conversation.messages],
  );

  const privacy = useMemo(
    () => analyzeConversationPrivacy(eligibleMessages, hiddenIds),
    [eligibleMessages, hiddenIds],
  );

  const previewPayload = useMemo(
    () => buildSharePayload({ conversation, hiddenIds, redactSecrets, hideDocuments }),
    [conversation, hiddenIds, redactSecrets, hideDocuments],
  );

  const includedCount = previewPayload.messages.length;
  const url = activeShare?.token ? shareUrl(activeShare.token) : '';

  const settingsDirty = Boolean(
    activeShare && (
      activeShare.redactSecrets !== redactSecrets ||
      activeShare.hideDocuments !== hideDocuments ||
      JSON.stringify([...hiddenIds].sort()) !== JSON.stringify([...(activeShare.hiddenIds ?? [])].sort())
    ),
  );

  const toggleMessageHidden = (id) => {
    setHiddenIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleCreate = async () => {
    if (busy || includedCount === 0) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const created = await createShareLink(previewPayload);
      onSaveShare({
        token: created.token,
        manageToken: created.manageToken,
        createdAt: created.createdAt,
        redactSecrets,
        hideDocuments,
        hiddenIds: [...hiddenIds],
        includedCount,
      });
      setNotice('Read-only share link created.');
    } catch (err) {
      setError(err.message || 'Could not create share link.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdate = async () => {
    if (busy || !activeShare?.token || includedCount === 0) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await updateShareLink(activeShare.token, activeShare.manageToken, previewPayload);
      onSaveShare({
        ...activeShare,
        redactSecrets,
        hideDocuments,
        hiddenIds: [...hiddenIds],
        includedCount,
      });
      setNotice('Shared snapshot updated.');
    } catch (err) {
      setError(err.message || 'Could not update share link.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevoke = async () => {
    if (busy || !activeShare?.token) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await revokeShareLink(activeShare.token, activeShare.manageToken);
      onSaveShare(null);
      setNotice('Share link revoked. Previous viewers can no longer open this chat.');
    } catch (err) {
      setError(err.message || 'Could not revoke share link.');
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <dialog
      ref={dialog}
      className="account-dialog share-dialog"
      aria-labelledby="share-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="study-header">
        <div className="study-heading">
          <span className="study-icon" aria-hidden="true"><FiShare2 /></span>
          <div>
            <h2 id="share-dialog-title">Share conversation</h2>
            <p>Create a read-only link and control what is hidden before anyone sees it.</p>
          </div>
        </div>
        <button className="icon-btn" type="button" onClick={onClose} aria-label="Close share dialog">
          <FiX />
        </button>
      </div>

      {activeShare?.token && (
        <section className="share-active-box" aria-label="Active share link">
          <div className="share-active-head">
            <span className="share-status-badge">
              <FiLock aria-hidden="true" />
              <span>Read-only link active</span>
            </span>
            <small>
              {activeShare.includedCount ?? includedCount} {(activeShare.includedCount ?? includedCount) === 1 ? 'message' : 'messages'}
              {activeShare.redactSecrets ? ' · Secrets masked' : ''}
            </small>
          </div>
          <div className="share-link-row">
            <input
              type="text"
              readOnly
              value={url}
              aria-label="Shareable read-only URL"
              onFocus={(event) => event.target.select()}
            />
            <button type="button" className="new-chat share-copy-btn" onClick={copyLink}>
              {copied ? <FiCheck aria-hidden="true" /> : <FiCopy aria-hidden="true" />}
              <span>{copied ? 'Copied' : 'Copy link'}</span>
            </button>
            <a
              className="copy-btn share-open-link"
              href={url}
              target="_blank"
              rel="noreferrer"
              title="Open read-only view in a new tab"
            >
              <FiExternalLink aria-hidden="true" />
              <span>Preview</span>
            </a>
          </div>
          <div className="share-revoke-row">
            <span>Need to cut off access? Revoking immediately wipes the shared snapshot.</span>
            <button
              type="button"
              className="share-revoke-btn"
              disabled={busy}
              onClick={handleRevoke}
            >
              <FiSlash aria-hidden="true" />
              <span>Revoke link</span>
            </button>
          </div>
        </section>
      )}

      <section className="share-privacy-section" aria-label="Privacy and redaction controls">
        <div className="share-section-title">
          <FiShield aria-hidden="true" />
          <strong>Hide sensitive content</strong>
          {privacy.totalMatches > 0 && (
            <span className="share-detect-pill">
              {privacy.totalMatches} detected ({privacy.categories.join(', ')})
            </span>
          )}
        </div>

        <label className="share-toggle">
          <input
            type="checkbox"
            checked={redactSecrets}
            onChange={(event) => setRedactSecrets(event.target.checked)}
          />
          <span>
            <strong>Mask detected secrets &amp; personal info</strong>
            <small>Replaces API keys, bearer tokens, passwords, emails, and phone numbers with [REDACTED].</small>
          </span>
        </label>

        {privacy.hasDocuments && (
          <label className="share-toggle">
            <input
              type="checkbox"
              checked={hideDocuments}
              onChange={(event) => setHideDocuments(event.target.checked)}
            />
            <span>
              <strong>Hide attached documents &amp; file excerpts</strong>
              <small>Removes PDF/text attachments and their passages from the shared snapshot.</small>
            </span>
          </label>
        )}

        <div className="share-messages-header">
          <span>Messages to share ({includedCount} of {eligibleMessages.length} visible)</span>
          <div className="share-messages-actions">
            {hiddenIds.size > 0 && (
              <button
                type="button"
                className="account-link"
                onClick={() => setHiddenIds(new Set())}
              >
                Show all
              </button>
            )}
            <button
              type="button"
              className="account-link"
              onClick={() => setShowPreview((value) => !value)}
            >
              {showPreview ? 'Hide preview' : 'Preview shared text'}
            </button>
          </div>
        </div>

        <ul className="share-message-list" aria-label="Choose messages to include or hide">
          {eligibleMessages.map((message) => {
            const isHidden = hiddenIds.has(message.id);
            const matchInfo = privacy.perMessageMatches.get(message.id);
            const textForPreview = redactSecrets
              ? snippet(previewPayload.messages.find((m) => m.id === message.id)?.content ?? message.content)
              : snippet(message.content);
            return (
              <li key={message.id} className={`share-message-item${isHidden ? ' is-hidden' : ''}`}>
                <div className="share-message-meta">
                  <span className="share-role">{message.role === 'user' ? 'You' : 'Nova'}</span>
                  {matchInfo?.count > 0 && (
                    <span className="share-sensitive-tag">
                      {matchInfo.count} {matchInfo.categories[0]}
                    </span>
                  )}
                  {message.documents?.length > 0 && (
                    <span className="share-doc-tag">
                      <FiFileText aria-hidden="true" /> {message.documents.length}
                    </span>
                  )}
                </div>
                <p className="share-message-snippet">
                  {isHidden ? 'Hidden from shared link' : textForPreview}
                </p>
                <button
                  type="button"
                  className={`share-hide-btn${isHidden ? ' hidden' : ''}`}
                  onClick={() => toggleMessageHidden(message.id)}
                  aria-pressed={isHidden}
                >
                  {isHidden ? <FiEye aria-hidden="true" /> : <FiEyeOff aria-hidden="true" />}
                  <span>{isHidden ? 'Hidden' : 'Hide'}</span>
                </button>
              </li>
            );
          })}
        </ul>

        {showPreview && (
          <div className="share-preview-box" aria-label="Sanitized preview">
            <div className="share-preview-head">
              <strong>Recipient preview</strong>
              <small>{includedCount} {includedCount === 1 ? 'message' : 'messages'}</small>
            </div>
            {previewPayload.messages.length === 0 ? (
              <p className="note">All messages are hidden. Show at least one message to create a link.</p>
            ) : (
              previewPayload.messages.map((m) => (
                <div key={m.id} className="share-preview-turn">
                  <strong>{m.role === 'user' ? 'You' : 'Nova'}:</strong>
                  <span>{m.content || '(comparison / attachment)'}</span>
                </div>
              ))
            )}
          </div>
        )}
      </section>

      {error && (
        <p className="account-error" role="alert">
          <FiAlertTriangle aria-hidden="true" /> {error}
        </p>
      )}
      {notice && !error && <p className="share-notice" role="status">{notice}</p>}

      <div className="settings-footer share-footer">
        <button type="button" className="copy-btn" onClick={onClose}>Close</button>
        {activeShare?.token ? (
          <button
            type="button"
            className="new-chat"
            disabled={busy || !settingsDirty || includedCount === 0}
            onClick={handleUpdate}
          >
            <FiRefreshCw aria-hidden="true" />
            <span>{busy ? 'Updating…' : 'Update shared view'}</span>
          </button>
        ) : (
          <button
            type="button"
            className="new-chat"
            disabled={busy || includedCount === 0}
            onClick={handleCreate}
          >
            <FiShare2 aria-hidden="true" />
            <span>{busy ? 'Creating…' : 'Create read-only link'}</span>
          </button>
        )}
      </div>
    </dialog>
  );
}
