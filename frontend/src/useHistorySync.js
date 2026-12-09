import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { accountRequest } from './api.js';
import { isSavedConversation } from './useConversations.js';

function snapshot(conversations) {
  return JSON.stringify(conversations.filter(isSavedConversation).map((chat) => ({
    id: chat.id,
    title: chat.title,
    messages: chat.messages.map(({ id, role, content, createdAt, error, stopped }) => ({
      id, role, content, createdAt, error: error || null, stopped: Boolean(stopped),
    })),
    updatedAt: chat.updatedAt,
    pinned: Boolean(chat.pinned),
    archived: Boolean(chat.archived),
  })));
}

export function useHistorySync(account, conversations, streaming, replaceConversations) {
  const current = useMemo(() => account && !streaming ? snapshot(conversations) : '',
    [account, conversations, streaming]);
  const saved = useRef(null);
  if (account && !saved.current) {
    saved.current = { version: account.history.version, content: snapshot(account.history.conversations) };
  }
  const latest = useRef({ current, streaming });
  useLayoutEffect(() => {
    latest.current = { current, streaming };
  }, [current, streaming]);

  const busy = useRef(false);
  const conflict = useRef(false);
  const [status, setStatus] = useState({ message: '', pending: false });
  const sync = useCallback(async (reload = false) => {
    if (!account || busy.current || latest.current.streaming || (conflict.current && !reload)) return;
    busy.current = true;
    const { current: content } = latest.current;
    const { username } = account;
    try {
      if (!reload && content !== saved.current.content) {
        setStatus({ message: '', pending: true });
        const { version } = await accountRequest('/history', {
          method: 'POST', username, body: { version: saved.current.version, conversations: JSON.parse(content) },
        });
        saved.current = { version, content };
      } else {
        const path = reload ? '/history' : `/history?version=${saved.current.version}`;
        const remote = await accountRequest(path, { username });
        if (latest.current.current !== content || latest.current.streaming) return;
        if (remote) {
          const remoteContent = snapshot(remote.conversations);
          saved.current = { version: remote.version, content: remoteContent };
          latest.current.current = remoteContent;
          replaceConversations(remote.conversations);
        }
        conflict.current = false;
      }
      setStatus({ message: '', pending: false });
    } catch (error) {
      conflict.current = error.status === 409;
      setStatus({ message: error.message, pending: false, conflict: conflict.current });
    } finally {
      busy.current = false;
    }
  }, [account, replaceConversations]);

  useEffect(() => {
    if (!account || streaming || current === saved.current.content) return;
    void sync();
  }, [account, current, streaming, sync]);

  useEffect(() => {
    if (!account) return;
    const refresh = () => { void sync(); };
    const timer = setInterval(refresh, 5000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [account, sync]);

  const unsaved = Boolean(account && (streaming || current !== saved.current.content));
  useEffect(() => {
    if (!unsaved) return;
    const confirmLeave = (event) => event.preventDefault();
    window.addEventListener('beforeunload', confirmLeave);
    return () => window.removeEventListener('beforeunload', confirmLeave);
  }, [unsaved]);

  const clearSynced = useCallback(async () => {
    if (!account || busy.current) return;
    busy.current = true;
    setStatus({ message: '', pending: true });
    try {
      const { version } = await accountRequest('/history', {
        method: 'DELETE',
        username: account.username,
      });
      saved.current = { version, content: '[]' };
      latest.current.current = '[]';
      conflict.current = false;
      replaceConversations([]);
      setStatus({ message: '', pending: false });
    } catch (error) {
      setStatus({ message: error.message, pending: false });
      throw error;
    } finally {
      busy.current = false;
    }
  }, [account, replaceConversations]);

  return { ...status, unsaved, reload: () => sync(true), clearSynced };
}
