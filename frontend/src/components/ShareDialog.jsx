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
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}â€¦` : clean;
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
              {activeShare.redactSecrets ? ' Â· Secrets masked' : ''}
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
    </dialog>
  );
}
