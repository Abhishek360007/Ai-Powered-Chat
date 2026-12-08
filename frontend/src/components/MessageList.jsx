import { useLayoutEffect, useRef } from 'react';
import Message from './Message.jsx';

export default function MessageList({
  messages,
  onEdit,
  onRegenerate,
  disabled,
  readOnly = false,
  onInspectDocument,
  onPreferBranch,
  onSaveAiSummary,
  onSavePrompt,
  settings,
  catalog,
}) {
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
          const promptText = messages[index - 1]?.role === 'user' ? messages[index - 1].content : '';
          return (
            <Message
              key={m.id}
              message={m}
              promptText={promptText}
              disabled={disabled}
              readOnly={readOnly}
              contextDocuments={activeDocuments}
              onInspectDocument={onInspectDocument}
              onPreferBranch={(branchIndex) => onPreferBranch?.(m.id, branchIndex)}
              onSaveAiSummary={(summary) => onSaveAiSummary?.(m.id, summary)}
              onSavePrompt={onSavePrompt}
              settings={settings}
              catalog={catalog}
              onEdit={(text) => onEdit?.(index, text)}
              onRegenerate={() => onRegenerate?.(index)}
              canRegenerate={!readOnly && !m.pending && messages[index - 1]?.role === 'user'}
            />
          );
        })}
      </div>
    </section>
  );
}
