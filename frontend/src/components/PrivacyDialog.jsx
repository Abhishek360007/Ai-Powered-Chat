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
    </dialog>
  );
}
