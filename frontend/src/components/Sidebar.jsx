import { useState } from 'react';
import {
  FiArchive,
  FiCheck,
  FiDownload,
  FiEdit2,
  FiFileText,
  FiFolder,
  FiMessageSquare,
  FiMoon,
  FiPlus,
  FiSearch,
  FiStar,
  FiSun,
  FiTrash2,
  FiX,
} from 'react-icons/fi';

export default function Sidebar({
  open,
  conversations,
  activeId,
  theme,
  importStatus,
  accountPanel,
  onToggleTheme,
  onNew,
  onSelect,
  onDelete,
  onRename,
  onTogglePin,
  onToggleArchive,
  onExport,
  onImport,
  onClose,
}) {
  const [query, setQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');

  const archivedCount = conversations.filter((conversation) => conversation.archived).length;
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visibleConversations = conversations
    .filter((conversation) => Boolean(conversation.archived) === showArchived)
    .filter((conversation) => {
      if (!normalizedQuery) return true;
      return (
        conversation.title.toLocaleLowerCase().includes(normalizedQuery) ||
        conversation.messages.some((message) =>
          message.content?.toLocaleLowerCase().includes(normalizedQuery),
        )
      );
    })
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt - a.updatedAt);

  const beginRename = (conversation) => {
    setEditingId(conversation.id);
    setEditTitle(conversation.title);
  };

  const saveRename = (event, id) => {
    event.preventDefault();
    if (editTitle.trim()) onRename(id, editTitle);
    setEditingId(null);
  };

  return (
    <>
      <div className={`backdrop ${open ? 'show' : ''}`} onClick={onClose} />
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="brand">
          <img src="/favicon.svg" alt="" className="brand-logo" />
          <span>Nova</span>
          <button className="icon-btn close-btn" onClick={onClose} aria-label="Close sidebar">
            <FiX />
          </button>
        </div>

        <button className="new-chat" onClick={onNew}>
          <FiPlus /> New chat
        </button>

        <label className="history-search">
          <FiSearch aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search chats and messages"
            aria-label="Search chats and messages"
          />
        </label>

        <div className="history-filter" aria-label="Conversation view">
          <button
            className={!showArchived ? 'selected' : ''}
            aria-pressed={!showArchived}
            onClick={() => setShowArchived(false)}
          >
            Chats
          </button>
          <button
            className={showArchived ? 'selected' : ''}
            aria-pressed={showArchived}
            onClick={() => setShowArchived(true)}
          >
            <FiArchive /> Archived{archivedCount > 0 ? ` (${archivedCount})` : ''}
          </button>
        </div>

        <nav className="history" aria-label="Conversations">
          {visibleConversations.map((c) => (
            <div
              key={c.id}
              className={`history-item ${c.id === activeId ? 'active' : ''}`}
              onClick={() => onSelect(c.id)}
            >
              {editingId === c.id ? (
                <form
                  className="history-rename-form"
                  onClick={(event) => event.stopPropagation()}
                  onSubmit={(event) => saveRename(event, c.id)}
                >
                  <input
                    autoFocus
                    value={editTitle}
                    onChange={(event) => setEditTitle(event.target.value)}
                    aria-label={`Rename ${c.title}`}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') setEditingId(null);
                    }}
                  />
                  <button className="icon-btn history-action" type="submit" aria-label="Save name">
                    <FiCheck />
                  </button>
                  <button
                    className="icon-btn history-action"
                    type="button"
                    aria-label="Cancel rename"
                    onClick={() => setEditingId(null)}
                  >
                    <FiX />
                  </button>
                </form>
              ) : (
                <>
                  {c.pinned ? (
                    <FiStar className="history-icon pinned-icon" />
                  ) : (
                    <FiMessageSquare className="history-icon" />
                  )}
                  <span className="history-title">{c.title}</span>
                  <div className="history-actions" onClick={(event) => event.stopPropagation()}>
                    <button
                      className="icon-btn history-action"
                      aria-label={`${c.pinned ? 'Unpin' : 'Pin'} ${c.title}`}
                      aria-pressed={Boolean(c.pinned)}
                      title={c.pinned ? 'Unpin chat' : 'Pin chat'}
                      onClick={() => onTogglePin(c.id)}
                    >
                      <FiStar />
                    </button>
                    <button
                      className="icon-btn history-action"
                      aria-label={`Rename ${c.title}`}
                      title="Rename chat"
                      onClick={() => beginRename(c)}
                    >
                      <FiEdit2 />
                    </button>
                    <button
                      className="icon-btn history-action"
                      aria-label={`${c.archived ? 'Unarchive' : 'Archive'} ${c.title}`}
                      title={c.archived ? 'Unarchive chat' : 'Archive chat'}
                      onClick={() => onToggleArchive(c.id)}
                    >
                      <FiArchive />
                    </button>
                    <button
                      className="icon-btn history-action delete-btn"
                      aria-label={`Delete ${c.title}`}
                      title="Delete chat"
                      onClick={() => onDelete(c.id)}
                    >
                      <FiTrash2 />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}
          {visibleConversations.length === 0 && (
            <p className="history-empty">
              {normalizedQuery ? 'No matching chats.' : showArchived ? 'No archived chats.' : 'No chats yet.'}
            </p>
          )}
        </nav>

        <section className="conversation-tools" aria-label="Conversation import and export">
          <div className="conversation-tools-heading">Current chat</div>
          <div className="conversation-export">
            <button type="button" onClick={() => onExport('markdown')} title="Download as Markdown">
              <FiFileText /> Markdown
            </button>
            <button type="button" onClick={() => onExport('json')} title="Download as JSON">
              <FiDownload /> JSON
            </button>
          </div>
          <label className="conversation-import">
            <FiFolder /> Import JSON
            <input
              type="file"
              accept=".json,application/json"
              aria-label="Import a Nova conversation JSON file"
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) onImport(file);
                event.target.value = '';
              }}
            />
          </label>
          <p className="import-status" role="status" aria-live="polite">
            {importStatus}
          </p>
        </section>

        {accountPanel}
        <button className="theme-toggle" onClick={onToggleTheme}>
          {theme === 'dark' ? <FiSun /> : <FiMoon />}
          {theme === 'dark' ? 'Light mode' : 'Dark mode'}
        </button>
      </aside>
    </>
  );
}
