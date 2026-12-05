import { useLayoutEffect, useRef } from 'react';
import Message from './Message.jsx';

export default function MessageList({ messages, onEdit, onRegenerate, disabled, onInspectDocument }) {
  const scroller = useRef(null);
  const follow = useRef(true);

  useLayoutEffect(() => {
    const element = scroller.current;
    if (follow.current) element.scrollTop = element.scrollHeight;
  }, [messages]);

  let activeDocuments = [];

  return (
    <section
      className="messages"
      aria-label="Conversation messages"
      ref={scroller}
      onScroll={(event) => {
        const { clientHeight, scrollHeight, scrollTop } = event.currentTarget;
        follow.current = scrollHeight - scrollTop - clientHeight < 80;
      }}
    >
      <div className="message-column">
        {messages.map((m, index) => {
          if (m.role === 'user' && m.documents?.length) {
            activeDocuments = m.documents;
          }
          return (
            <Message
              key={m.id}
              message={m}
              disabled={disabled}
              contextDocuments={activeDocuments}
              onInspectDocument={onInspectDocument}
              onEdit={(text) => onEdit(index, text)}
              onRegenerate={() => onRegenerate(index)}
              canRegenerate={!m.pending && messages[index - 1]?.role === 'user'}
            />
          );
        })}
      </div>
    </section>
  );
}
