import { useCallback, useEffect, useState } from 'react';
import {
  archiveAndStartBranch,
  createForkedConversation,
  sanitizeConversationBranches,
  switchConversationBranch,
} from './branching.js';

const STORAGE_KEY = 'nova.conversations.v1';

function newConversation() {
  return {
    id: crypto.randomUUID(),
    title: 'New chat',
    messages: [],
    updatedAt: Date.now(),
    pinned: false,
    archived: false,
  };
}

export function loadLocalConversations() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (Array.isArray(saved) && saved.length > 0) {
      // A reply that was still streaming when the page closed is no longer pending
      return saved.map((c) => ({
        ...c,
        pinned: Boolean(c.pinned),
        archived: Boolean(c.archived),
        ...(c.branches ? { branches: sanitizeConversationBranches(c.branches) } : {}),
        messages: c.messages.map((m) => ({
          ...m,
          pending: false,
          ...(m.comparison
            ? {
                comparison: {
                  ...m.comparison,
                  branches: m.comparison.branches.map((b) => ({ ...b, pending: false })),
                },
              }
            : {}),
        })),
      }));
    }
  } catch {
    /* corrupted storage: start fresh */
  }
  return [newConversation()];
}

export function getLocalHistorySummary() {
  const local = loadLocalConversations().filter(isSavedConversation);
  let bytes = 0;
  try {
    bytes = (localStorage.getItem(STORAGE_KEY) ?? '').length;
  } catch {
    bytes = 0;
  }
  return {
    count: local.length,
    bytes,
    conversations: local,
  };
}

export function clearLocalHistoryStorage() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable */
  }
}

/** Keeps every conversation in localStorage so chats survive a page reload. */
export function useConversations(accountHistory) {
  const [conversations, setConversations] = useState(() =>
    accountHistory ? withDraft(accountHistory.conversations) : loadLocalConversations(),
  );
  const [activeId, setActiveId] = useState(() =>
    (conversations.find((c) => !c.archived) ?? conversations[0]).id,
  );

  useEffect(() => {
    if (!accountHistory) {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(conversations));
      } catch {
        /* localStorage quota exceeded for very large document attachments */
      }
    }
  }, [accountHistory, conversations]);

  const active = conversations.find((c) => c.id === activeId) ?? conversations[0];

  const create = useCallback(() => {
    const fresh = newConversation();
    setConversations((list) => [
      fresh,
      ...list.filter((c) => c.archived || c.messages.length > 0),
    ]);
    setActiveId(fresh.id);
  }, []);

  const remove = useCallback(
    (id) => {
      const rest = conversations.filter((c) => c.id !== id);
      const next = rest.length > 0 ? rest : [newConversation()];
      setConversations(next);
      if (id === activeId) {
        setActiveId((rest.find((c) => !c.archived) ?? next[0]).id);
      }
    },
    [conversations, activeId],
  );

  const rename = useCallback((id, title) => {
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;
    setConversations((list) =>
      list.map((c) => (c.id === id ? { ...c, title: trimmedTitle } : c)),
    );
  }, []);

  const togglePinned = useCallback((id) => {
    setConversations((list) =>
      list.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c)),
    );
  }, []);

  const setArchived = useCallback((id, archived) => {
    setConversations((list) =>
      list.map((c) => (c.id === id ? { ...c, archived } : c)),
    );
  }, []);

  const setShare = useCallback((id, share) => {
    setConversations((list) =>
      list.map((c) => (c.id === id ? { ...c, share } : c)),
    );
  }, []);

  const restoreConversation = useCallback((conversation) => {
    setConversations((list) => [conversation, ...list]);
    setActiveId(conversation.id);
  }, []);

  const replaceConversations = useCallback((list) => {
    setConversations((current) => {
      const drafts = current.filter((c) => !isSavedConversation(c));
      return withDraft([...drafts, ...list]);
    });
  }, []);

  const copyLocalConversations = useCallback(() => {
    const copies = loadLocalConversations().filter(isSavedConversation).map((conversation) => ({
      ...conversation,
      id: crypto.randomUUID(),
    }));
    setConversations((list) => [...copies, ...list]);
    if (copies[0]) setActiveId(copies[0].id);
  }, []);

  const clearAllConversations = useCallback(() => {
    const fresh = newConversation();
    setConversations([fresh]);
    setActiveId(fresh.id);
  }, []);

  /** Applies `updater` to the messages of one conversation. */
  const updateMessages = useCallback((id, updater) => {
    setConversations((list) =>
      list
        .map((c) => {
          if (c.id !== id) return c;
          const messages = updater(c.messages);
          const firstUser = messages.find((m) => m.role === 'user');
          const title =
            c.title === 'New chat' && firstUser
              ? firstUser.content.slice(0, 48) + (firstUser.content.length > 48 ? '…' : '')
              : c.title;
          return { ...c, messages, title, updatedAt: Date.now() };
        })
        .sort((a, b) => b.updatedAt - a.updatedAt),
    );
  }, []);

  /** Losslessly archives existing messages from splitIndex onward and starts a sibling branch. */
  const startBranch = useCallback((id, splitIndex, replacementTail) => {
    setConversations((list) =>
      list
        .map((c) => {
          if (c.id !== id) return c;
          const branched = archiveAndStartBranch(c, splitIndex, replacementTail);
          const firstUser = branched.messages.find((m) => m.role === 'user');
          const title =
            branched.title === 'New chat' && firstUser
              ? firstUser.content.slice(0, 48) + (firstUser.content.length > 48 ? '…' : '')
              : branched.title;
          return { ...branched, title, updatedAt: Date.now() };
        })
        .sort((a, b) => b.updatedAt - a.updatedAt),
    );
  }, []);

  /** Switches active conversation thread between saved sibling branches at splitIndex. */
  const switchBranch = useCallback((id, splitIndex, targetBranchIndex) => {
    setConversations((list) =>
      list.map((c) => (c.id === id ? switchConversationBranch(c, splitIndex, targetBranchIndex) : c)),
    );
  }, []);

  /** Forks a conversation up through a chosen message into a new standalone sidebar thread. */
  const forkConversation = useCallback((sourceId, throughIndex) => {
    const source = conversations.find((c) => c.id === sourceId);
    const forked = createForkedConversation(source, throughIndex);
    if (!forked) return null;
    setConversations((list) => [forked, ...list]);
    setActiveId(forked.id);
    return forked;
  }, [conversations]);

  return {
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
    switchBranch,
    forkConversation,
  };
}

export function isSavedConversation(c) {
  return c.messages.length > 0 || c.pinned || c.archived || c.title !== 'New chat';
}

function withDraft(list) {
  return list.length ? list : [newConversation()];
}
