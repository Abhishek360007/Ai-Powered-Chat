import { useEffect, useRef, useState } from 'react';
import { FiMenu } from 'react-icons/fi';
import Sidebar from './components/Sidebar.jsx';
import MessageList from './components/MessageList.jsx';
import Composer from './components/Composer.jsx';
import AccountDialog from './components/AccountDialog.jsx';
import { isSavedConversation, loadLocalConversations, useConversations } from './useConversations.js';
import { useHistorySync } from './useHistorySync.js';
import { accountRequest, streamChat, clearConversation } from './api.js';
import { downloadConversation, parseConversationImport } from './conversationExport.js';

function initialTheme() {
  const saved = localStorage.getItem('nova.theme');
  if (saved) return saved;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export default function App() {
  const [account, setAccount] = useState(undefined);
  const [accountError, setAccountError] = useState('');
  const [accountDialog, setAccountDialog] = useState(false);
  const [theme, setTheme] = useState(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('nova.theme', theme);
  }, [theme]);

  const loadAccount = async (username) => {
    setAccountError('');
    try {
      const name = username ?? (await accountRequest()).username;
      const history = name ? await accountRequest('/history', { username: name }) : null;
      setAccount(name ? { username: name, history } : null);
    } catch (error) {
      setAccountError(error.message);
    }
  };

  useEffect(() => { void loadAccount(); }, []);

  const signOut = async () => {
    try {
      await accountRequest('/logout', { method: 'POST', username: account.username });
      setAccount(null);
      setAccountError('');
    } catch (error) {
      if (error.status === 401) setAccount(null);
      else setAccountError(error.message);
    }
  };

  if (account === undefined) {
    return <main className="account-loading">
      <img src="/favicon.svg" alt="" width="44" height="44" />
      <p role="status">{accountError || 'Loading Nova…'}</p>
      {accountError && <button className="new-chat" onClick={() => loadAccount()}>Try again</button>}
    </main>;
  }

  return <>
    <ChatWorkspace
      key={account ? `account:${account.username}` : 'guest'}
      account={account}
      accountError={accountError}
      onSignIn={() => setAccountDialog(true)}
      onSignOut={signOut}
      theme={theme}
      onToggleTheme={() => setTheme((value) => value === 'dark' ? 'light' : 'dark')}
    />
    {accountDialog && <AccountDialog
      onClose={() => setAccountDialog(false)}
      onSignIn={(username) => {
        setAccountDialog(false);
        setAccount(undefined);
        void loadAccount(username);
      }}
    />}
  </>;
}

function ChatWorkspace({ account, accountError, onSignIn, onSignOut, theme, onToggleTheme }) {
  const {
    conversations,
    active,
    setActiveId,
    create,
    remove,
    rename,
    togglePinned,
    setArchived,
    restoreConversation,
    replaceConversations,
    copyLocalConversations,
    updateMessages,
  } = useConversations(account?.history);
  const [streaming, setStreaming] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [importStatus, setImportStatus] = useState('');
  const abortRef = useRef(null);
  const sync = useHistorySync(account, conversations, streaming, replaceConversations);
  const canCopyLocal = account && !conversations.some(isSavedConversation) &&
    loadLocalConversations().some(isSavedConversation);

  const send = async (text, priorMessages = active.messages) => {
    const conversationId = active.id;
    const replyId = crypto.randomUUID();
    const history = account ? priorMessages
      .filter((m) => m.content.trim() && !m.error && !m.pending && !m.stopped)
      .slice(-20)
      .map(({ role, content }) => ({ role, content: content.slice(0, 16000) })) : undefined;

    updateMessages(conversationId, (messages) => [
      ...messages,
      { id: crypto.randomUUID(), role: 'user', content: text, createdAt: Date.now() },
      { id: replyId, role: 'assistant', content: '', createdAt: Date.now(), pending: true },
    ]);

    const patchReply = (patch) =>
      updateMessages(conversationId, (messages) =>
        messages.map((m) => (m.id === replyId ? { ...m, ...patch(m) } : m)),
      );

    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);

    try {
      await streamChat({
        message: text,
        conversationId,
        history,
        signal: controller.signal,
        onToken: (token) => patchReply((m) => ({ content: m.content + token })),
      });
      patchReply(() => ({ pending: false }));
    } catch (err) {
      if (err.name === 'AbortError') {
        patchReply((m) => ({ pending: false, stopped: true, content: m.content }));
      } else {
        patchReply(() => ({ pending: false, error: err.message || 'Something went wrong.' }));
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const retry = (assistantId) => {
    const index = active.messages.findIndex((m) => m.id === assistantId);
    const prompt = active.messages[index - 1];
    if (!prompt || prompt.role !== 'user') return;
    updateMessages(active.id, (messages) => messages.filter((_, i) => i < index - 1));
    send(prompt.content, active.messages.slice(0, index - 1));
  };

  const stop = () => abortRef.current?.abort();

  const deleteConversation = (id) => {
    if (streaming && id === active.id) stop();
    if (!account) clearConversation(id);
    remove(id);
  };

  const toggleConversationArchive = (id) => {
    const conversation = conversations.find((item) => item.id === id);
    if (!conversation) return;

    const shouldArchive = !conversation.archived;
    setArchived(id, shouldArchive);

    if (shouldArchive && id === active.id) {
      if (streaming) stop();
      const next = conversations.find((item) => item.id !== id && !item.archived);
      if (next) setActiveId(next.id);
      else create();
    }
  };

  const selectConversation = (id) => {
    if (streaming) stop();
    setActiveId(id);
    setSidebarOpen(false);
  };

  const newChat = () => {
    if (streaming) stop();
    create();
    setSidebarOpen(false);
  };

  const importConversation = async (file) => {
    try {
      const conversation = parseConversationImport(await file.text());
      if (streaming) stop();
      restoreConversation(conversation);
      setImportStatus(`Imported "${conversation.title}".`);
    } catch (error) {
      setImportStatus(
        error instanceof SyntaxError ? 'The selected file is not valid JSON.' : error.message,
      );
    }
  };

  return (
    <div className="app">
      <Sidebar
        open={sidebarOpen}
        conversations={conversations}
        activeId={active.id}
        theme={theme}
        importStatus={importStatus}
        onToggleTheme={onToggleTheme}
        onNew={newChat}
        onSelect={selectConversation}
        onDelete={deleteConversation}
        onRename={rename}
        onTogglePin={togglePinned}
        onToggleArchive={toggleConversationArchive}
        onExport={(format) => downloadConversation(active, format)}
        onImport={importConversation}
        onClose={() => setSidebarOpen(false)}
        accountPanel={account ? (
          <section className="account-panel" aria-label="Account and sync">
            <div className="account-heading">
              <strong>{account.username}</strong>
              <button className="account-link" disabled={sync.unsaved || sync.pending} onClick={onSignOut}>Sign out</button>
            </div>
            <p role="status" className={sync.message || accountError ? 'account-error' : ''}>
              {accountError || sync.message || (sync.unsaved ? 'Saving chats…' : 'Chats synced')}
            </p>
            {sync.conflict && <button className="account-link" onClick={() => {
              if (window.confirm('Reload synced history and discard unsaved changes on this device?')) void sync.reload();
            }}>Reload synced history</button>}
            {canCopyLocal && <button className="account-link" onClick={copyLocalConversations}>
              Copy chats from this browser
            </button>}
          </section>
        ) : (
          <button className="new-chat" onClick={onSignIn} disabled={streaming}>Sign in to sync chats</button>
        )}
      />

      <main className="chat">
        <header className="chat-header">
          <button className="icon-btn menu-btn" onClick={() => setSidebarOpen(true)} aria-label="Open sidebar">
            <FiMenu />
          </button>
          <h1>{active.title}</h1>
        </header>

        <MessageList messages={active.messages} onSuggestion={send} onRetry={retry} disabled={streaming} />
        <Composer onSend={send} onStop={stop} streaming={streaming} />
      </main>
    </div>
  );
}
