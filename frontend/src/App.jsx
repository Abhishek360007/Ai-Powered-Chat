import { useEffect, useRef, useState } from 'react';
import { FiArrowUpRight, FiBookOpen, FiColumns, FiCpu, FiList, FiLock, FiMenu, FiMoon, FiPenTool, FiPlus, FiShare2, FiShield, FiSliders, FiSun, FiUser, FiX } from 'react-icons/fi';
import Sidebar from './components/Sidebar.jsx';
import MessageList from './components/MessageList.jsx';
import Composer from './components/Composer.jsx';
import AccountDialog from './components/AccountDialog.jsx';
import WorkspaceTools from './components/WorkspaceTools.jsx';
import ResponseSettings, { DEFAULT_SETTINGS } from './components/ResponseSettings.jsx';
import StudyMode from './components/StudyMode.jsx';
import DocumentViewerDialog from './components/DocumentViewerDialog.jsx';
import ShareDialog from './components/ShareDialog.jsx';
import SharedChatView from './components/SharedChatView.jsx';
import PromptLibraryDialog from './components/PromptLibraryDialog.jsx';
import PrivacyDialog from './components/PrivacyDialog.jsx';
import PersonaDialog from './components/PersonaDialog.jsx';
import {
  clearLocalHistoryStorage,
  getLocalHistorySummary,
  isSavedConversation,
  loadLocalConversations,
  useConversations,
} from './useConversations.js';
import { usePromptLibrary } from './usePromptLibrary.js';
import { extractTemplateVariables } from './promptLibrary.js';
import { usePersonas } from './usePersonas.js';
import { mergePersonaDocuments } from './personas.js';
import { useHistorySync } from './useHistorySync.js';
import { accountRequest, fetchModelSettings, streamChat, clearConversation, revokeShareLink } from './api.js';
import { downloadConversation, parseConversationImport } from './conversationExport.js';
import { retrieveRelevantSections, serializeDocumentsForApi } from './documentParser.js';

const STARTERS = [
  { icon: FiPenTool, label: 'Draft a message', prompt: 'Help me write a clear, friendly message about ' },
  { icon: FiBookOpen, label: 'Learn a topic', prompt: 'Help me understand this topic with a simple example: ' },
  { icon: FiList, label: 'Make a plan', prompt: 'Help me break this goal into a practical plan: ' },
];

function initialTheme() {
  const saved = localStorage.getItem('nova.theme');
  if (saved) return saved;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function initialResponseSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem('nova.response-settings'));
    return { ...DEFAULT_SETTINGS, ...saved };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [sharedToken, setSharedToken] = useState(
    () => new URLSearchParams(window.location.search).get('share'),
  );
  const [account, setAccount] = useState(undefined);
  const [accountError, setAccountError] = useState('');
  const [accountDialog, setAccountDialog] = useState(false);
  const [theme, setTheme] = useState(initialTheme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('nova.theme', theme);
  }, [theme]);

  useEffect(() => {
    const onPopState = () => {
      setSharedToken(new URLSearchParams(window.location.search).get('share'));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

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

  useEffect(() => {
    if (!sharedToken) void loadAccount();
  }, [sharedToken]);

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

  if (sharedToken) {
    return (
      <SharedChatView
        token={sharedToken}
        theme={theme}
        onToggleTheme={() => setTheme((value) => value === 'dark' ? 'light' : 'dark')}
        onExitShare={() => {
          window.history.replaceState({}, '', window.location.pathname);
          setSharedToken(null);
        }}
      />
    );
  }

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
    setShare,
    restoreConversation,
    replaceConversations,
    copyLocalConversations,
    clearAllConversations,
    updateMessages,
    startBranch,
  } = useConversations(account?.history);
  const [streaming, setStreaming] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState(false);
  const [importStatus, setImportStatus] = useState('');
  const [draft, setDraft] = useState('');
  const [draftDocuments, setDraftDocuments] = useState([]);
  const [streamAnnouncement, setStreamAnnouncement] = useState('');
  const [settings, setSettings] = useState(initialResponseSettings);
  const [showSettings, setShowSettings] = useState(false);
  const [showStudyMode, setShowStudyMode] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showPersonas, setShowPersonas] = useState(false);
  const [promptLibraryState, setPromptLibraryState] = useState(null);
  const [viewerState, setViewerState] = useState(null);
  const promptLib = usePromptLibrary();
  const {
    personas,
    activePersona,
    activePersonaId,
    selectPersona,
    addPersona,
    updatePersona,
    duplicatePersona,
    deletePersona,
    restoreStarters: restoreStarterPersonasList,
  } = usePersonas();
  const [compareMode, setCompareMode] = useState(false);
  const [compareModels, setCompareModels] = useState(['', '']);
  const [compareTemps, setCompareTemps] = useState([0.2, 0.8]);
  const [catalog, setCatalog] = useState(null);
  const [catalogError, setCatalogError] = useState('');
  const [catalogAttempt, setCatalogAttempt] = useState(0);
  const abortRef = useRef(null);
  const streamTextBuffer = useRef('');
  const composerInput = useRef(null);
  const menuButton = useRef(null);
  const hideSidebarButton = useRef(null);
  const sync = useHistorySync(account, conversations, streaming, replaceConversations);
  const canCopyLocal = account && !conversations.some(isSavedConversation) &&
    loadLocalConversations().some(isSavedConversation);

  useEffect(() => {
    const drawer = window.matchMedia('(max-width: 740px)');
    const handleResize = ({ matches }) => {
      if (!matches) setSidebarOpen(false);
    };
    drawer.addEventListener('change', handleResize);
    return () => drawer.removeEventListener('change', handleResize);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchModelSettings(controller.signal).then(setCatalog).catch((error) => {
      if (error.name !== 'AbortError') setCatalogError(error.message);
    });
    return () => controller.abort();
  }, [catalogAttempt]);

  useEffect(() => {
    localStorage.setItem('nova.response-settings', JSON.stringify(settings));
  }, [settings]);

  const availableModels = catalog?.models ?? [];
  const resolvedCompareModels = [
    availableModels.includes(compareModels[0]) ? compareModels[0] : (availableModels[0] ?? ''),
    availableModels.includes(compareModels[1])
      ? compareModels[1]
      : (availableModels[1] ?? availableModels[0] ?? ''),
  ];

  const preferBranch = (messageId, branchIndex) => {
    updateMessages(active.id, (messages) =>
      messages.map((m) => {
        if (m.id !== messageId || !m.comparison) return m;
        const chosen = m.comparison.branches[branchIndex];
        return {
          ...m,
          content: chosen?.content || m.content,
          comparison: { ...m.comparison, preferredIndex: branchIndex },
        };
      }),
    );
  };

  const saveAiSummary = (messageId, aiSummary) => {
    updateMessages(active.id, (messages) =>
      messages.map((m) =>
        m.id === messageId && m.comparison
          ? { ...m, comparison: { ...m.comparison, aiSummary } }
          : m,
      ),
    );
  };

  const applyPersonaToSettings = (persona) => {
    if (!persona) return;
    setSettings({
      model: persona.model ?? '',
      temperature: persona.temperature ?? null,
      maxTokens: persona.maxTokens ?? null,
      systemPrompt: persona.systemPrompt ?? '',
    });
  };

  const handleSelectPersona = (personaId) => {
    selectPersona(personaId);
    const chosen = personas.find((p) => p.id === personaId);
    if (chosen) applyPersonaToSettings(chosen);
  };

  const handleAddPersona = (draftPersona) => {
    const created = addPersona(draftPersona);
    if (created) applyPersonaToSettings(created);
    return created;
  };

  const handleUpdatePersona = (id, patch) => {
    const updated = updatePersona(id, patch);
    if (id === activePersonaId && updated) applyPersonaToSettings(updated);
    return updated;
  };

  const send = async (text, promptIndex = active.messages.length, attachedDocuments, regenerateOnly = false) => {
    if (abortRef.current) return;
    const conversationId = active.id;
    const replyId = crypto.randomUUID();
    const oldPrompt = active.messages[promptIndex];
    const oldReply = active.messages[promptIndex + 1];
    const previousDocuments = active.messages.slice(0, promptIndex).reverse()
      .find((message) => message.role === 'user' && message.documents?.length)?.documents ?? [];
    const baseDocuments = attachedDocuments?.length
      ? attachedDocuments
      : oldPrompt?.documents?.length ? oldPrompt.documents : previousDocuments;
    const documents = mergePersonaDocuments(activePersona?.documents, baseDocuments);
    const retrievalPlan = documents?.length ? retrieveRelevantSections(text, documents) : null;
    const retrieval = retrievalPlan?.filtered
      ? {
          filtered: true,
          selectedCount: retrievalPlan.selectedCount,
          totalSections: retrievalPlan.totalSections,
        }
      : null;
    const serializedDocs = serializeDocumentsForApi(documents, text);
    const history = active.messages.slice(0, promptIndex)
      .filter((m) => m.content?.trim() && !m.error && !m.pending && !m.stopped)
      .slice(-20)
      .map(({ role, content }) => ({ role, content: content.slice(0, 16000) }));
    const customSystemPrompt = (settings.systemPrompt ?? activePersona?.systemPrompt ?? '').trim();
    const requestSettings = {
      ...settings,
      model: catalog?.models.includes(settings.model) ? settings.model : null,
      systemPrompt: customSystemPrompt || null,
    };
    const isRegen = promptIndex < active.messages.length;
    const branchSplit = isRegen ? (regenerateOnly ? promptIndex + 1 : promptIndex) : promptIndex;
    const useComparison = compareMode || (isRegen && Boolean(oldReply?.comparison));
    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);
    setStreamAnnouncement(useComparison ? 'Comparing two models.' : 'Nova is responding.');
    streamTextBuffer.current = '';

    const pushBranchMessages = (assistantMessage) => {
      const replacementTail = isRegen && regenerateOnly
        ? [assistantMessage]
        : [
            {
              id: isRegen ? crypto.randomUUID() : (oldPrompt?.id ?? crypto.randomUUID()),
              role: 'user',
              content: text,
              documents,
              createdAt: isRegen ? Date.now() : (oldPrompt?.createdAt ?? Date.now()),
            },
            assistantMessage,
          ];

      if (isRegen) {
        startBranch(conversationId, branchSplit, replacementTail);
      } else {
        updateMessages(conversationId, (messages) => [...messages, ...replacementTail]);
      }
    };

    if (useComparison) {
      const modelsPair = !compareMode && oldReply?.comparison?.models?.length === 2
        ? oldReply.comparison.models
        : resolvedCompareModels;
      const sameModel = modelsPair[0] && modelsPair[0] === modelsPair[1];
      const initialBranches = modelsPair.map((model, idx) => ({
        model: model || catalog?.defaultModel || 'Default model',
        temperatureOverride: sameModel ? compareTemps[idx] : null,
        content: '',
        pending: true,
        error: null,
        stopped: false,
        durationMs: null,
      }));

      pushBranchMessages({
        id: replyId,
        role: 'assistant',
        content: '',
        createdAt: Date.now(),
        pending: true,
        ...(retrieval ? { retrieval } : {}),
        comparison: {
          models: modelsPair,
          preferredIndex: 0,
          branches: initialBranches,
        },
      });

      const patchBranch = (branchIndex, patch) => {
        updateMessages(conversationId, (messages) =>
          messages.map((m) => {
            if (m.id !== replyId || !m.comparison) return m;
            const branches = m.comparison.branches.map((branch, idx) =>
              idx === branchIndex ? { ...branch, ...patch(branch) } : branch,
            );
            const preferred = branches[m.comparison.preferredIndex];
            const fallback = branches.find((b) => b.content?.trim());
            return {
              ...m,
              content: preferred?.content?.trim() ? preferred.content : (fallback?.content ?? ''),
              comparison: { ...m.comparison, branches },
            };
          }),
        );
      };

      const runBranch = async (branchIndex, model, tempOverride) => {
        const startedAt = performance.now();
        try {
          await streamChat({
            message: text,
            conversationId: `${conversationId}:cmp:${branchIndex}`,
            history,
            settings: {
              ...requestSettings,
              model: catalog?.models.includes(model) ? model : null,
              ...(tempOverride != null ? { temperature: tempOverride } : {}),
            },
            documents: serializedDocs,
            signal: controller.signal,
            onToken: (token) => {
              patchBranch(branchIndex, (branch) => ({ content: branch.content + token }));
            },
          });
          patchBranch(branchIndex, () => ({
            pending: false,
            durationMs: Math.round(performance.now() - startedAt),
          }));
        } catch (err) {
          const durationMs = Math.round(performance.now() - startedAt);
          if (err.name === 'AbortError') {
            patchBranch(branchIndex, () => ({ pending: false, stopped: true, durationMs }));
          } else {
            patchBranch(branchIndex, () => ({
              pending: false,
              error: err.message || 'Something went wrong.',
              durationMs,
            }));
          }
        }
      };

      try {
        await Promise.allSettled([
          runBranch(0, modelsPair[0], sameModel ? compareTemps[0] : null),
          runBranch(1, modelsPair[1], sameModel ? compareTemps[1] : null),
        ]);
        updateMessages(conversationId, (messages) =>
          messages.map((m) => (m.id === replyId ? { ...m, pending: false } : m)),
        );
        setStreamAnnouncement('Both model responses finished.');
      } finally {
        abortRef.current = null;
        setStreaming(false);
      }
      return;
    }

    pushBranchMessages({
      id: replyId,
      role: 'assistant',
      content: '',
      createdAt: Date.now(),
      pending: true,
      ...(retrieval ? { retrieval } : {}),
    });

    const patchReply = (patch) =>
      updateMessages(conversationId, (messages) =>
        messages.map((m) => (m.id === replyId ? { ...m, ...patch(m) } : m)),
      );

    try {
      await streamChat({
        message: text,
        conversationId,
        history,
        settings: requestSettings,
        documents: serializedDocs,
        signal: controller.signal,
        onToken: (token) => {
          patchReply((m) => ({ content: m.content + token }));
          streamTextBuffer.current += token;
          if (/[.!?]\s$/.test(streamTextBuffer.current) || streamTextBuffer.current.length >= 120) {
            setStreamAnnouncement(`Nova: ${streamTextBuffer.current.trim()}`);
            streamTextBuffer.current = '';
          }
        },
      });
      patchReply(() => ({ pending: false }));
      setStreamAnnouncement(streamTextBuffer.current.trim()
        ? `Nova: ${streamTextBuffer.current.trim()} Response finished.`
        : 'Nova finished responding.');
      streamTextBuffer.current = '';
    } catch (err) {
      if (err.name === 'AbortError') {
        patchReply((m) => ({ pending: false, stopped: true, content: m.content }));
        setStreamAnnouncement('Response stopped.');
      } else {
        patchReply(() => ({ pending: false, error: err.message || 'Something went wrong.' }));
        setStreamAnnouncement('Nova could not finish responding.');
      }
    } finally {
      abortRef.current = null;
      setStreaming(false);
    }
  };

  const regenerate = (index, text) => {
    const prompt = active.messages[index];
    if (abortRef.current || prompt?.role !== 'user') return false;
    const reply = active.messages[index + 1];
    const firstLaterMessage = index + (reply?.role === 'assistant' ? 2 : 1);
    if (text === undefined && firstLaterMessage < active.messages.length &&
      !window.confirm('Regenerate this reply and remove the messages that follow it?')) return false;
    if (text !== undefined) {
      void send(text, index, undefined, false);
    } else {
      void send(prompt.content, index, undefined, true);
    }
    return true;
  };

  const stop = () => abortRef.current?.abort();

  const closeSidebar = () => {
    if (!sidebarOpen) return;
    setSidebarOpen(false);
    setTimeout(() => menuButton.current?.focus(), 0);
  };

  const showSidebar = () => {
    if (window.matchMedia('(max-width: 740px)').matches) {
      setSidebarOpen(true);
      return;
    }
    setSidebarHidden(false);
    requestAnimationFrame(() => hideSidebarButton.current?.focus());
  };

  const hideSidebar = () => {
    setSidebarHidden(true);
    requestAnimationFrame(() => menuButton.current?.focus());
  };

  const deleteConversation = (id) => {
    const target = conversations.find((item) => item.id === id);
    if (streaming && id === active.id) stop();
    if (target?.share?.token) {
      void revokeShareLink(target.share.token, target.share.manageToken).catch(() => {});
    }
    if (!account) clearConversation(id);
    remove(id);
  };

  const revokeSharesFor = async (list) => {
    const shared = list.filter((item) => item.share?.token);
    await Promise.allSettled(
      shared.map((item) => revokeShareLink(item.share.token, item.share.manageToken)),
    );
    return shared.length;
  };

  const clearLocalHistory = async () => {
    const { count, conversations: localList } = getLocalHistorySummary();
    if (streaming && !account) stop();
    await revokeSharesFor(localList);
    await Promise.allSettled(localList.map((item) => clearConversation(item.id)));
    clearLocalHistoryStorage();
    if (!account) {
      clearAllConversations();
      setDraft('');
      setDraftDocuments([]);
    }
    return count;
  };

  const clearSyncedHistory = async () => {
    if (!account) return;
    if (streaming) stop();
    await revokeSharesFor(conversations);
    await sync.clearSynced();
    clearAllConversations();
    setDraft('');
    setDraftDocuments([]);
  };

  const revokeAllShares = async () => {
    const shared = conversations.filter((item) => item.share?.token);
    await revokeSharesFor(shared);
    shared.forEach((item) => setShare(item.id, null));
    return shared.length;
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
    if (id !== active.id) setDraft('');
    setDraftDocuments([]);
    setActiveId(id);
    closeSidebar();
  };

  const newChat = () => {
    if (streaming) stop();
    setDraft('');
    setDraftDocuments([]);
    create();
    closeSidebar();
  };

  const importConversation = async (file) => {
    try {
      const conversation = parseConversationImport(await file.text());
      if (streaming) stop();
      setDraft('');
      restoreConversation(conversation);
      setImportStatus(`Imported "${conversation.title}".`);
    } catch (error) {
      setImportStatus(
        error instanceof SyntaxError ? 'The selected file is not valid JSON.' : error.message,
      );
    }
  };

  const empty = active.messages.length === 0;

  return (
    <div className={`app${sidebarHidden ? ' sidebar-hidden' : ''}`}>
      <Sidebar
        open={sidebarOpen}
        conversations={conversations.filter(isSavedConversation)}
        activeId={active.id}
        onNew={newChat}
        onSelect={selectConversation}
        onDelete={deleteConversation}
        onRename={rename}
        onTogglePin={togglePinned}
        onToggleArchive={toggleConversationArchive}
        onClose={closeSidebar}
        onHide={hideSidebar}
        hideButtonRef={hideSidebarButton}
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
          <button className="sign-in" onClick={onSignIn} disabled={streaming}>
            <span className="sign-in-icon"><FiUser /></span>
            <span><strong>Sign in</strong><small>Sync chats across devices</small></span>
            <FiArrowUpRight className="sign-in-arrow" />
          </button>
        )}
      />

      <main className="chat" inert={sidebarOpen}>
        <header className="chat-header">
          <button className="icon-btn menu-btn" ref={menuButton}
            onClick={showSidebar} aria-label="Open sidebar" title="Show sidebar"
            aria-controls="chat-sidebar" aria-expanded={sidebarOpen}>
            <FiMenu />
          </button>
          <div className="chat-location">
            <button
              type="button"
              className="workspace-persona-btn"
              onClick={() => setShowPersonas(true)}
              title="Switch AI persona or manage workspaces"
              aria-label={`Active workspace persona: ${activePersona?.name || 'Default Nova'}`}
            >
              <FiCpu aria-hidden="true" />
              <span className="location-label">{activePersona?.name || 'Default Nova'}</span>
              {activePersona?.documents?.length > 0 && (
                <span className="workspace-doc-count" title="Default knowledge docs attached">
                  {activePersona.documents.length}
                </span>
              )}
            </button>
            <span className="location-divider" aria-hidden="true">/</span>
            {empty ? <span className="chat-title">{active.title}</span> : <h1 className="chat-title">{active.title}</h1>}
          </div>
          <div className="header-tools">
            {active.share?.token ? (
              <button
                type="button"
                className="shared-header-pill"
                onClick={() => setShowShare(true)}
                title="Manage or revoke read-only share link"
              >
                <FiLock aria-hidden="true" />
                <span>Shared</span>
              </button>
            ) : (
              <button
                className="icon-btn header-action"
                disabled={empty || streaming}
                onClick={() => setShowShare(true)}
                aria-label="Share read-only link"
                title="Share read-only link"
              >
                <FiShare2 />
              </button>
            )}
            <button
              className={`icon-btn header-action${compareMode ? ' active' : ''}`}
              onClick={() => setCompareMode((value) => !value)}
              aria-label="Compare two models"
              aria-pressed={compareMode}
              title="Compare two models side by side"
            >
              <FiColumns />
            </button>
            <button className="icon-btn header-action" onClick={() => setShowSettings(true)}
              aria-label="Response settings" title="Response settings">
              <FiSliders />
            </button>
            <button className="icon-btn header-action" onClick={() => setShowStudyMode(true)}
              aria-label="Study mode" title="Study mode">
              <FiBookOpen />
            </button>
            <button className="icon-btn header-action" onClick={() => setShowPrivacy(true)}
              aria-label="Privacy controls" title="Privacy & data controls">
              <FiShield />
            </button>
            <button className="icon-btn header-action" onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}>
              {theme === 'dark' ? <FiSun /> : <FiMoon />}
            </button>
            <WorkspaceTools canExport={isSavedConversation(active)} canShare={!empty && !streaming}
              onShare={() => setShowShare(true)}
              onOpenPrivacy={() => setShowPrivacy(true)}
              onExport={(format) => downloadConversation(active, format)} onImport={importConversation} />
          </div>
        </header>

        <div className={`import-status ${importStatus ? 'shown' : ''}`} role="status">
          {importStatus}
          {importStatus && <button className="icon-btn" aria-label="Dismiss import message" onClick={() => setImportStatus('')}><FiX /></button>}
        </div>
        <div className={`chat-content ${empty ? 'is-empty' : ''}`}>
          {empty && <div className="welcome">
            <h1>What are you<br /><em>working on?</em></h1>
          </div>}
          {!empty && <MessageList key={active.id} messages={active.messages} onEdit={regenerate}
            onRegenerate={(index) => regenerate(index - 1)} disabled={streaming}
            onPreferBranch={preferBranch}
            onSaveAiSummary={saveAiSummary}
            onSavePrompt={(content) => setPromptLibraryState({ initialDraft: { title: '', category: 'General', content } })}
            settings={settings}
            catalog={catalog}
            onInspectDocument={(documents, documentIndex = 0, sectionRef = null) =>
              setViewerState({ documents, documentIndex, sectionRef })} />}
          <Composer onSend={(text, documents) => send(text, active.messages.length, documents)}
            onStop={stop} streaming={streaming}
            text={draft} setText={setDraft} inputRef={composerInput}
            attachments={draftDocuments} setAttachments={setDraftDocuments}
            compareMode={compareMode}
            onToggleCompare={setCompareMode}
            availableModels={availableModels}
            compareModels={resolvedCompareModels}
            onChangeCompareModels={setCompareModels}
            compareTemps={compareTemps}
            onChangeCompareTemps={setCompareTemps}
            promptTemplates={promptLib.templates}
            onOpenPromptLibrary={() => setPromptLibraryState({})}
            onSaveDraftPrompt={(content) => setPromptLibraryState({ initialDraft: { title: '', category: 'General', content } })}
            onPickPromptTemplate={(template) => {
              if (extractTemplateVariables(template.content).length > 0) {
                setPromptLibraryState({ initialFill: template });
              } else {
                promptLib.recordTemplateUse(template.id);
                setDraft(template.content);
                requestAnimationFrame(() => composerInput.current?.focus());
              }
            }}
            onInspectDocument={(documents, documentIndex = 0, sectionRef = null) =>
              setViewerState({ documents, documentIndex, sectionRef })}
            activePersona={activePersona}
            onOpenPersonas={() => setShowPersonas(true)}
            contextDocuments={mergePersonaDocuments(
              activePersona?.documents,
              [...active.messages].reverse()
                .find((message) => message.role === 'user' && message.documents?.length)?.documents ?? [],
            )} />
          {empty && <section className="starters" aria-labelledby="starter-heading">
            <h2 id="starter-heading">Start with</h2>
            <div className="starter-list">
              {STARTERS.map(({ icon: Icon, label, prompt }) => (
                <button key={label} className="starter" disabled={streaming} onClick={() => {
                  setDraft(prompt);
                  composerInput.current?.focus();
                }}>
                  <Icon className="starter-icon" />
                  <span>{label}</span>
                  <FiArrowUpRight className="starter-arrow" />
                </button>
              ))}
            </div>
            <div className="persona-quick-bar" aria-label="Workspace personas">
              <span className="persona-quick-label">Workspace:</span>
              {personas.slice(0, 5).map((persona) => (
                <button
                  key={persona.id}
                  type="button"
                  className={`persona-quick-chip${activePersonaId === persona.id ? ' active' : ''}`}
                  aria-pressed={activePersonaId === persona.id}
                  disabled={streaming}
                  onClick={() => handleSelectPersona(persona.id)}
                  title={persona.tagline || persona.name}
                >
                  <span>{persona.name}</span>
                  {persona.documents?.length > 0 && <small>{persona.documents.length}</small>}
                </button>
              ))}
              <button
                type="button"
                className="persona-quick-chip persona-quick-manage"
                disabled={streaming}
                onClick={() => setShowPersonas(true)}
              >
                <FiPlus aria-hidden="true" />
                <span>Manage personas</span>
              </button>
            </div>
          </section>}
        </div>
      </main>
      <div className="screen-reader-text" role="status" aria-live="polite" aria-atomic="true">
        {streamAnnouncement}
      </div>
      {showSettings && <ResponseSettings catalog={catalog} settings={settings} onChange={setSettings}
        activePersona={activePersona}
        onOpenPersonas={() => {
          setShowSettings(false);
          setShowPersonas(true);
        }}
        onClose={() => setShowSettings(false)} error={catalogError} onRetry={() => {
          setCatalogError('');
          setCatalogAttempt((attempt) => attempt + 1);
        }} />}
      {showPersonas && <PersonaDialog
        personas={personas}
        activePersonaId={activePersonaId}
        catalog={catalog}
        onSelectPersona={handleSelectPersona}
        onAddPersona={handleAddPersona}
        onUpdatePersona={handleUpdatePersona}
        onDeletePersona={deletePersona}
        onDuplicatePersona={duplicatePersona}
        onRestoreStarters={restoreStarterPersonasList}
        onInspectDocument={(documents, documentIndex = 0, sectionRef = null) =>
          setViewerState({ documents, documentIndex, sectionRef })}
        onClose={() => setShowPersonas(false)}
      />}
      {showStudyMode && <StudyMode
        messages={active.messages}
        documents={mergePersonaDocuments(
          activePersona?.documents,
          [...active.messages].reverse()
            .find((message) => message.role === 'user' && message.documents?.length)?.documents ?? [],
        )}
        settings={settings}
        catalog={catalog}
        onClose={() => setShowStudyMode(false)}
      />}
      {viewerState && <DocumentViewerDialog
        documents={viewerState.documents}
        initialDocumentIndex={viewerState.documentIndex}
        initialRef={viewerState.sectionRef}
        onClose={() => setViewerState(null)}
      />}
      {showShare && <ShareDialog
        conversation={active}
        onSaveShare={(share) => setShare(active.id, share)}
        onClose={() => setShowShare(false)}
      />}
      {showPrivacy && <PrivacyDialog
        account={account}
        conversations={conversations}
        catalog={catalog}
        streaming={streaming}
        onClearLocal={clearLocalHistory}
        onClearSynced={clearSyncedHistory}
        onRevokeAllShares={revokeAllShares}
        onSignIn={() => {
          setShowPrivacy(false);
          onSignIn();
        }}
        onClose={() => setShowPrivacy(false)}
      />}
      {promptLibraryState && <PromptLibraryDialog
        templates={promptLib.templates}
        initialDraft={promptLibraryState.initialDraft ?? null}
        initialFill={promptLibraryState.initialFill ?? null}
        onUseTemplate={(template, filledText) => {
          promptLib.recordTemplateUse(template.id);
          setDraft(filledText);
          setPromptLibraryState(null);
          requestAnimationFrame(() => composerInput.current?.focus());
        }}
        onAddTemplate={promptLib.addTemplate}
        onUpdateTemplate={promptLib.updateTemplate}
        onDeleteTemplate={promptLib.deleteTemplate}
        onTogglePin={promptLib.togglePinTemplate}
        onRestoreStarters={promptLib.restoreStarters}
        onClose={() => setPromptLibraryState(null)}
      />}
    </div>
  );
}
