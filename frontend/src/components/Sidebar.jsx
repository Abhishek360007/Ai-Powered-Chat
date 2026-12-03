import { useEffect, useRef, useState } from 'react';
import {
  FiArchive,
  FiCheck,
  FiEdit2,
  FiMessageSquare,
  FiPlus,
  FiSearch,
  FiSidebar,
  FiStar,
  FiTrash2,
  FiX,
} from 'react-icons/fi';

const SIDEBAR_WIDTH_KEY = 'nova.sidebar-width';
const DEFAULT_WIDTH = 260;
const MIN_WIDTH = 220;
const MAX_WIDTH = 520;

function maxSidebarWidth() {
  return Math.max(MIN_WIDTH, Math.min(MAX_WIDTH, window.innerWidth - 460));
}

function savedSidebarWidth() {
  const saved = Number(localStorage.getItem(SIDEBAR_WIDTH_KEY));
  return saved >= MIN_WIDTH && saved <= MAX_WIDTH ? saved : DEFAULT_WIDTH;
}

export default function Sidebar({
  open,
  conversations,
  activeId,
  accountPanel,
  onNew,
  onSelect,
  onDelete,
  onRename,
  onTogglePin,
  onToggleArchive,
  onClose,
  onHide,
  hideButtonRef,
}) {
  const [query, setQuery] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const closeButton = useRef(null);
  const [preferredWidth, setPreferredWidth] = useState(savedSidebarWidth);
  const [maxWidth, setMaxWidth] = useState(maxSidebarWidth);
  const [resizing, setResizing] = useState(false);
  const drag = useRef(null);
  const width = Math.min(preferredWidth, maxWidth);

  useEffect(() => {
    const updateMaxWidth = () => setMaxWidth(maxSidebarWidth());
    window.addEventListener('resize', updateMaxWidth);
    return () => window.removeEventListener('resize', updateMaxWidth);
  }, []);

  const clampWidth = (value) => Math.max(MIN_WIDTH, Math.min(maxWidth, Math.round(value)));

  const saveWidth = (value) => {
    setPreferredWidth(value);
    localStorage.setItem(SIDEBAR_WIDTH_KEY, String(value));
  };

  const startResize = (event) => {
    if (event.button !== 0 || (event.pointerType === 'mouse' && !(event.buttons & 1)) || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, startX: event.clientX, startWidth: width, preferredWidth, width };
    setResizing(true);
  };

  const finishResize = (event) => {
    const gesture = drag.current;
    if (gesture?.pointerId !== event.pointerId) return;
    drag.current = null;
    setResizing(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (gesture.width !== gesture.startWidth) saveWidth(gesture.width);
  };

  const moveResize = (event) => {
    const gesture = drag.current;
    if (gesture?.pointerId !== event.pointerId) return;
    // A mouse may keep emitting pointer events if another button is still held.
    if (event.pointerType === 'mouse' && !(event.buttons & 1)) {
      finishResize(event);
      return;
    }
    gesture.width = clampWidth(gesture.startWidth + event.clientX - gesture.startX);
    setPreferredWidth(gesture.width === gesture.startWidth ? gesture.preferredWidth : gesture.width);
  };

  const resizeWithKeyboard = (event) => {
    const widths = {
      ArrowLeft: width - 16,
      ArrowRight: width + 16,
      Home: MIN_WIDTH,
      End: maxWidth,
    };
    if (!Object.hasOwn(widths, event.key)) return;
    event.preventDefault();
    saveWidth(clampWidth(widths[event.key]));
  };

  useEffect(() => {
    if (!open) return;
    closeButton.current?.focus();
  }, [open]);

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
      <div className={`backdrop ${open ? 'show' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside id="chat-sidebar" className={`sidebar ${open ? 'open' : ''} ${resizing ? 'is-resizing' : ''}`}
        style={{ '--sidebar-width': `${width}px` }} aria-label="Chat history"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && open && !editingId) onClose();
        }}>
        <div className="brand">
          <img src="/favicon.svg" alt="" className="brand-logo" />
          <span>Nova</span>
          <button className="icon-btn hide-sidebar-btn" ref={hideButtonRef} onClick={onHide}
            aria-label="Hide sidebar" title="Hide sidebar" aria-controls="chat-sidebar" aria-expanded="true">
            <FiSidebar />
          </button>
          <button className="icon-btn close-btn" ref={closeButton} onClick={onClose} aria-label="Close sidebar">
            <FiX />
          </button>
        </div>

        <button className="new-chat" onClick={onNew}>
          <FiPlus /> New chat
        </button>

        <h2 className="history-heading">History</h2>
        <label className="history-search">
          <FiSearch aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search chats"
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

        <nav className="history" aria-label="Conversations"
          aria-description="Use Up and Down arrows to move between chats, then press Enter to open one."
          onKeyDown={(event) => {
            if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
            if (!event.target.classList.contains('history-select')) return;
            const items = Array.from(event.currentTarget.querySelectorAll('.history-select'));
            const currentIndex = items.indexOf(event.target);
            if (currentIndex < 0 || !items.length) return;
            const nextIndex = event.key === 'Home' ? 0
              : event.key === 'End' ? items.length - 1
                : Math.max(0, Math.min(items.length - 1, currentIndex + (event.key === 'ArrowDown' ? 1 : -1)));
            event.preventDefault();
            items[nextIndex].focus();
          }}>
          {visibleConversations.map((c) => (
            <div
              key={c.id}
              className={`history-item ${c.id === activeId ? 'active' : ''}`}
            >
              {editingId === c.id ? (
                <form
                  className="history-rename-form"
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
                  <button className="history-select" onClick={() => onSelect(c.id)}
                    aria-current={c.id === activeId ? 'page' : undefined} title={c.title}>
                    {c.pinned ? <FiStar className="history-icon pinned-icon" /> : <FiMessageSquare className="history-icon" />}
                    <span className="history-title">{c.title}</span>
                  </button>
                  <div className="history-actions">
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
                      onClick={() => {
                        if (window.confirm(`Delete “${c.title}”?`)) onDelete(c.id);
                      }}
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

        <div className="sidebar-footer">{accountPanel}</div>
        <div className="sidebar-resize-handle" role="separator" tabIndex={0}
          aria-label="Resize chat sidebar" aria-controls="chat-sidebar" aria-orientation="vertical"
          aria-valuemin={MIN_WIDTH} aria-valuemax={maxWidth} aria-valuenow={width}
          aria-valuetext={`${width} pixels wide`}
          title="Hold the left mouse button and drag, or use Left and Right arrows."
          onPointerDown={startResize} onPointerMove={moveResize} onPointerUp={finishResize}
          onPointerCancel={finishResize} onLostPointerCapture={finishResize}
          onKeyDown={resizeWithKeyboard} />
      </aside>
    </>
  );
}
