import { useEffect, useState } from 'react';
import { FiAlertTriangle, FiArrowRight, FiEyeOff, FiLock, FiMoon, FiShield, FiSun } from 'react-icons/fi';
import { fetchSharedChat } from '../api.js';
import DocumentViewerDialog from './DocumentViewerDialog.jsx';
import MessageList from './MessageList.jsx';

export default function SharedChatView({ token, theme, onToggleTheme, onExitShare }) {
  const [state, setState] = useState({ status: 'loading', data: null, error: '' });
  const [viewerState, setViewerState] = useState(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchSharedChat(token, controller.signal)
      .then((data) => setState({ status: 'ready', data, error: '' }))
      .catch((error) => {
        if (error.name === 'AbortError') return;
        setState({
          status: error.status === 410 ? 'revoked' : 'error',
          data: null,
          error: error.message || 'Could not load shared conversation.',
        });
      });
    return () => controller.abort();
  }, [token]);

  return (
    <div className="shared-shell">
      <header className="chat-header shared-header">
        <div className="shared-brand">
          <img src="/favicon.svg" alt="" width="24" height="24" />
          <strong>Nova</strong>
          <span className="shared-readonly-pill">
            <FiLock aria-hidden="true" />
            <span>Read-only shared chat</span>
          </span>
        </div>
        <div className="header-tools">
          <button
            className="icon-btn header-action"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
          >
            {theme === 'dark' ? <FiSun /> : <FiMoon />}
          </button>
          <button type="button" className="new-chat shared-cta" onClick={onExitShare}>
            <span>Open Nova</span>
            <FiArrowRight aria-hidden="true" />
          </button>
        </div>
      </header>

      {state.status === 'loading' ? (
        <main className="account-loading">
          <img src="/favicon.svg" alt="" width="44" height="44" />
          <p role="status">Loading shared conversationâ€¦</p>
        </main>
      ) : state.status !== 'ready' ? (
        <main className="shared-unavailable">
          <div className="shared-unavailable-card">
            <span className="study-icon" aria-hidden="true"><FiAlertTriangle /></span>
            <h1>{state.status === 'revoked' ? 'Share link revoked' : 'Shared chat unavailable'}</h1>
            <p role="alert">{state.error}</p>
            <button type="button" className="new-chat" onClick={onExitShare}>
              Start a new chat in Nova
            </button>
          </div>
        </main>
      ) : (
      )}
    </div>
  );
}
