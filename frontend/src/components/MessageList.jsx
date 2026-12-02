import { useLayoutEffect, useRef } from 'react';
import Message from './Message.jsx';

export default function MessageList({ messages, onEdit, onRegenerate, disabled }) {
  const scroller = useRef(null);
  const follow = useRef(true);
  const last = messages.at(-1);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (follow.current) element.scrollTop = element.scrollHeight;
  }, [messages]);

  return (
    <section className="messages" aria-label="Conversation messages" ref={scroller} onScroll={(event) => {
      const { clientHeight, scrollHeight, scrollTop } = event.currentTarget;
      follow.current = scrollHeight - scrollTop - clientHeight < 80;
    }}>
      <span className="screen-reader-text" role="status">
        {last?.pending ? 'Nova is responding' : last?.error ? last.error : last?.stopped ? 'Response stopped' : 'Reply ready'}
      </span>
      <div className="message-column">
        {messages.map((m, index) => (
          <Message key={m.id} message={m} disabled={disabled}
            onEdit={(text) => onEdit(index, text)}
            onRegenerate={() => onRegenerate(index)}
            canRegenerate={!m.pending && messages[index - 1]?.role === 'user'} />
        ))}
      </div>
    </section>
  );
}
