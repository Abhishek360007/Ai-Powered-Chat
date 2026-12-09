import { useEffect, useRef, useState } from 'react';
import {
  FiCheck,
  FiCpu,
  FiDatabase,
  FiHardDrive,
  FiShield,
  FiSlash,
  FiTrash2,
  FiX,
} from 'react-icons/fi';
import { getLocalHistorySummary, isSavedConversation } from '../useConversations.js';

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function PrivacyDialog({
  account,
  conversations,
  catalog,
  streaming,
  onClearLocal,
  onClearSynced,
  onRevokeAllShares,
  onSignIn,
  onClose,
}) {
  const dialog = useRef(null);
  const [confirmAction, setConfirmAction] = useState(null);
  const [busy, setBusy] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  // Re-read localStorage summary whenever conversations or local clear action updates.
  void refreshTick;
  const localSummary = getLocalHistorySummary();
  const syncedCount = account ? conversations.filter(isSavedConversation).length : 0;
  const activeShares = conversations.filter((c) => c.share?.token);

  const runClearLocal = async () => {
    if (busy || streaming) return;
    setBusy(true);
    setError('');
    setStatusMessage('');
    try {
      const cleared = await onClearLocal();
      setConfirmAction(null);
      setRefreshTick((t) => t + 1);
      setStatusMessage(
        `Cleared ${cleared} local ${cleared === 1 ? 'chat' : 'chats'} from this browser.`,
      );
    } catch (err) {
      setError(err.message || 'Could not clear local history.');
    } finally {
      setBusy(false);
    }
  };

  const runClearSynced = async () => {
    if (busy || streaming || !account) return;
    setBusy(true);
    setError('');
    setStatusMessage('');
    try {
      await onClearSynced();
      setConfirmAction(null);
      setStatusMessage(`Cleared synced history for @${account.username} from the server.`);
    } catch (err) {
      setError(err.message || 'Could not clear synced history.');
    } finally {
      setBusy(false);
    }
  };

  const runRevokeAll = async () => {
    if (busy || !activeShares.length) return;
    setBusy(true);
    setError('');
    setStatusMessage('');
    try {
      const revoked = await onRevokeAllShares();
      setStatusMessage(`Revoked ${revoked} active share ${revoked === 1 ? 'link' : 'links'}.`);
    } catch (err) {
      setError(err.message || 'Could not revoke share links.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialog}
      className="account-dialog privacy-dialog"
      aria-labelledby="privacy-dialog-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <div className="study-header">
        <div className="study-heading">
          <span className="study-icon" aria-hidden="true"><FiShield /></span>
          <div>
            <h2 id="privacy-dialog-title">Privacy &amp; data controls</h2>
            <p>See where your chats are stored and clear local or synced history anytime.</p>
          </div>
        </div>
        <button className="icon-btn" type="button" onClick={onClose} aria-label="Close privacy controls">
          <FiX />
        </button>
      </div>

      <section className="privacy-section" aria-label="Where chats are stored">
        <h3 className="privacy-section-title">Where your chats are stored</h3>
        <div className="privacy-storage-list">
          <article className="privacy-storage-card">
            <div className="privacy-storage-head">
              <span className="privacy-storage-label">
                <FiHardDrive aria-hidden="true" />
                <strong>This browser (Local storage)</strong>
              </span>
              <span className="privacy-pill">
                {localSummary.count} {localSummary.count === 1 ? 'chat' : 'chats'} · {formatBytes(localSummary.bytes)}
              </span>
            </div>
            <p>
              Guest conversations, attached document text, prompt templates, and theme/model settings stay on this device in browser <code>localStorage</code>.
            </p>
          </article>

          <article className="privacy-storage-card">
            <div className="privacy-storage-head">
              <span className="privacy-storage-label">
                <FiDatabase aria-hidden="true" />
                <strong>Nova account sync (Server database)</strong>
              </span>
              <span className={`privacy-pill${account ? ' is-active' : ''}`}>
                {account
                  ? `@${account.username} · ${syncedCount} synced`
                  : 'Guest mode (not syncing)'}
              </span>
            </div>
            <p>
              When signed in, saved chat titles and message text sync to the server database so you can access them on other devices. Attached document files remain in your browser.
            </p>
          </article>

          <article className="privacy-storage-card">
            <div className="privacy-storage-head">
              <span className="privacy-storage-label">
                <FiCpu aria-hidden="true" />
                <strong>AI model &amp; shared links</strong>
              </span>
              <span className="privacy-pill">
                {catalog?.defaultModel || 'Configured model'}
              </span>
            </div>
            <p>
              Prompts and attached excerpts are sent to the configured AI provider only when you send a message. Shared read-only links stay on the server until you revoke them.
            </p>
          </article>
        </div>
      </section>

      <section className="privacy-section" aria-label="Clear history controls">
        <h3 className="privacy-section-title">Clear history</h3>

        <div className="privacy-action-row">
          <div className="privacy-action-info">
            <strong>Local browser history</strong>
            <small>
              {localSummary.count > 0
                ? `Removes ${localSummary.count} saved guest ${localSummary.count === 1 ? 'chat' : 'chats'} from this device.`
                : 'No saved guest chats in this browser.'}
            </small>
          </div>
          {confirmAction === 'local' ? (
            <div className="privacy-confirm-group">
              <button type="button" className="copy-btn" disabled={busy} onClick={() => setConfirmAction(null)}>
                Cancel
              </button>
              <button type="button" className="share-revoke-btn" disabled={busy} onClick={runClearLocal}>
                <FiTrash2 aria-hidden="true" />
                <span>{busy ? 'Clearing…' : 'Confirm clear'}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="share-revoke-btn"
              disabled={busy || streaming || localSummary.count === 0}
              onClick={() => setConfirmAction('local')}
            >
              <FiTrash2 aria-hidden="true" />
              <span>Clear local history</span>
            </button>
          )}
        </div>

        <div className="privacy-action-row">
          <div className="privacy-action-info">
            <strong>Synced account history</strong>
            <small>
              {account
                ? syncedCount > 0
                  ? `Deletes ${syncedCount} synced ${syncedCount === 1 ? 'chat' : 'chats'} for @${account.username} from the server.`
                  : `No synced chats stored for @${account.username}.`
                : 'Sign in to store or clear synced history across devices.'}
            </small>
          </div>
          {!account ? (
            <button type="button" className="account-link" onClick={onSignIn}>
              Sign in
            </button>
          ) : confirmAction === 'synced' ? (
            <div className="privacy-confirm-group">
              <button type="button" className="copy-btn" disabled={busy} onClick={() => setConfirmAction(null)}>
                Cancel
              </button>
              <button type="button" className="share-revoke-btn" disabled={busy} onClick={runClearSynced}>
                <FiTrash2 aria-hidden="true" />
                <span>{busy ? 'Clearing…' : 'Confirm clear'}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="share-revoke-btn"
              disabled={busy || streaming || syncedCount === 0}
              onClick={() => setConfirmAction('synced')}
            >
              <FiTrash2 aria-hidden="true" />
              <span>Clear synced history</span>
            </button>
          )}
        </div>

        <div className="privacy-action-row">
          <div className="privacy-action-info">
            <strong>Active read-only share links</strong>
            <small>
              {activeShares.length > 0
                ? `${activeShares.length} active share ${activeShares.length === 1 ? 'link' : 'links'} in this workspace.`
                : 'No active share links in this workspace.'}
            </small>
          </div>
          <button
            type="button"
            className="copy-btn privacy-revoke-all-btn"
            disabled={busy || activeShares.length === 0}
            onClick={runRevokeAll}
          >
            <FiSlash aria-hidden="true" />
            <span>Revoke all</span>
          </button>
        </div>
      </section>

      {error && <p className="account-error" role="alert">{error}</p>}
      {statusMessage && !error && (
        <p className="share-notice privacy-status-msg" role="status">
          <FiCheck aria-hidden="true" /> {statusMessage}
        </p>
      )}

      <div className="settings-footer">
        <span className="privacy-footer-note">Prompt templates and theme settings stay unchanged.</span>
        <button type="button" className="new-chat" onClick={onClose}>Done</button>
      </div>
    </dialog>
  );
}
