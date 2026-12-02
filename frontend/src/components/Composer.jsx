import { useLayoutEffect } from 'react';
import { FiArrowUp, FiSquare } from 'react-icons/fi';

const MAX_LENGTH = 4000;

export default function Composer({ onSend, onStop, streaming, text, setText, inputRef }) {
  useLayoutEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 200)}px`;
  }, [inputRef, text]);

  const submit = () => {
    const value = text.trim();
    if (!value || streaming) return;
    onSend(value);
    setText('');
  };

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    }
  };

  return (
    <footer className="composer">
      <div className="composer-box">
        <textarea
          ref={inputRef}
          rows={1}
          value={text}
          maxLength={MAX_LENGTH}
          placeholder="Message Nova…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          aria-label="Message"
        />
        <div className="composer-toolbar">
          <span className="hint"><kbd>Enter</kbd> to send</span>
          {streaming ? (
            <button className="send-btn stop" onClick={onStop} aria-label="Stop generating" title="Stop generating">
              <FiSquare />
            </button>
          ) : (
            <button className="send-btn" onClick={submit} disabled={!text.trim()} aria-label="Send message" title="Send message">
              <FiArrowUp />
            </button>
          )}
        </div>
      </div>
    </footer>
  );
}
