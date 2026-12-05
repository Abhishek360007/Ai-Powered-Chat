import { useEffect, useRef, useState } from 'react';
import {
  FiBookOpen,
  FiCheck,
  FiChevronLeft,
  FiChevronRight,
  FiHelpCircle,
  FiLayers,
  FiList,
  FiRefreshCw,
  FiX,
} from 'react-icons/fi';
import { streamChat } from '../api.js';
import { serializeDocumentsForApi } from '../documentParser.js';

const STUDY_FORMATS = [
  { id: 'flashcards', label: 'Flashcards', description: 'Recall key ideas before revealing them.', icon: FiLayers },
  { id: 'quiz', label: 'Quick quiz', description: 'Choose an answer, then check your understanding.', icon: FiHelpCircle },
  { id: 'steps', label: 'Step by step', description: 'Work through an explanation one step at a time.', icon: FiList },
];

function studyPrompt(format, topic) {
  const instructions = {
    flashcards: 'Create 8 concise question-and-answer flashcards that test useful recall.',
    quiz: 'Create 5 multiple-choice questions. Each must have exactly 4 distinct options, one correct option, and a short explanation.',
    steps: 'Create 5 clear, progressive learning steps. Each step must have a short explanation and a check question with its answer.',
  };
  const schema = {
    flashcards: '{"cards":[{"question":"...","answer":"..."}]}',
    quiz: '{"questions":[{"question":"...","options":["...","...","...","..."],"answer":"...","explanation":"..."}]}',
    steps: '{"steps":[{"title":"...","explanation":"...","checkQuestion":"...","answer":"..."}]}',
  };
  return `Create a study activity about: ${topic || 'the subject of our conversation'}.
${instructions[format]}
Return only valid JSON matching this shape, with no Markdown fences:
${schema[format]}
Keep the language clear, accurate, and appropriate for a learner.`;
}

function parseStudySet(format, response) {
  const start = response.indexOf('{');
  const end = response.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('Nova did not return a study set. Please try again.');

  let parsed;
  try {
    parsed = JSON.parse(response.slice(start, end + 1));
  } catch {
    throw new Error('The study set could not be read. Please try generating it again.');
  }

  const items = format === 'flashcards' ? parsed.cards
    : format === 'quiz' ? parsed.questions : parsed.steps;
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('The study set was empty. Please try generating it again.');
  }

  const valid = items.every((item) => {
    if (format === 'flashcards') return item.question?.trim() && item.answer?.trim();
    if (format === 'quiz') return item.question?.trim() && Array.isArray(item.options) &&
      item.options.length === 4 && item.options.every((option) => typeof option === 'string' && option.trim()) &&
      item.options.includes(item.answer) && item.explanation?.trim();
    return item.title?.trim() && item.explanation?.trim() && item.checkQuestion?.trim() && item.answer?.trim();
  });
  if (!valid) throw new Error('Nova returned an incomplete study set. Please try generating it again.');
  return items;
}

export default function StudyMode({ messages, documents, settings, catalog, onClose }) {
  const dialog = useRef(null);
  const controller = useRef(null);
  const [format, setFormat] = useState('flashcards');
  const [topic, setTopic] = useState('');
  const [items, setItems] = useState([]);
  const [index, setIndex] = useState(0);
  const [answer, setAnswer] = useState('');
  const [revealed, setRevealed] = useState(false);
  const [answersCorrect, setAnswersCorrect] = useState({});
  const [completed, setCompleted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const hasContext = messages.some((message) => message.content?.trim()) || documents.length > 0;
  const current = items[index];

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => {
      controller.current?.abort();
      element.close();
    };
  }, []);

  const generate = async () => {
    if (!topic.trim() && !hasContext) return;
    setLoading(true);
    setError('');
    controller.current = new AbortController();
    const context = messages
      .filter((message) => message.content?.trim() && !message.error && !message.pending)
      .slice(-10)
      .map(({ role, content }) => ({ role, content: content.slice(0, 4000) }));
    const requestSettings = {
      ...settings,
      model: catalog?.models.includes(settings.model) ? settings.model : null,
      maxTokens: Math.max(settings.maxTokens ?? 0, 2048),
    };

    try {
      let response = '';
      await streamChat({
        message: studyPrompt(format, topic.trim()),
        conversationId: crypto.randomUUID(),
        history: context,
        settings: requestSettings,
        documents: serializeDocumentsForApi(documents),
        signal: controller.current.signal,
        onToken: (token) => { response += token; },
      });
      setItems(parseStudySet(format, response));
      setIndex(0);
      setAnswer('');
      setRevealed(false);
      setAnswersCorrect({});
      setCompleted(false);
    } catch (requestError) {
      if (requestError.name !== 'AbortError') setError(requestError.message || 'Could not create a study set.');
    } finally {
      controller.current = null;
      setLoading(false);
    }
  };

  const reveal = () => {
    if (format === 'quiz' && !answer) return;
    if (format === 'quiz') {
      setAnswersCorrect((results) => ({ ...results, [index]: answer === current.answer }));
    }
    setRevealed(true);
  };

  const moveNext = () => {
    if (index === items.length - 1) {
      setCompleted(true);
      return;
    }
    setIndex((value) => value + 1);
    setAnswer('');
    setRevealed(false);
  };

  const restart = () => {
    setIndex(0);
    setAnswer('');
    setRevealed(false);
    setAnswersCorrect({});
    setCompleted(false);
  };

  return (
    <dialog className="account-dialog study-dialog" ref={dialog} aria-labelledby="study-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}>
      <header className="study-header">
        <div className="study-heading">
          <span className="study-icon"><FiBookOpen aria-hidden="true" /></span>
          <div>
            <h2 id="study-title">Study mode</h2>
            <p>Learn actively, one answer at a time.</p>
          </div>
        </div>
        <button className="icon-btn" type="button" aria-label="Close study mode" onClick={onClose}>
          <FiX />
        </button>
      </header>

      {!items.length ? (
        <>
          <fieldset className="study-formats" disabled={loading}>
            <legend>Choose a study activity</legend>
            {STUDY_FORMATS.map(({ id, label, description, icon: Icon }) => (
              <button key={id} type="button" className={`study-format${format === id ? ' selected' : ''}`}
                aria-pressed={format === id} onClick={() => setFormat(id)}>
                <Icon aria-hidden="true" />
                <span><strong>{label}</strong><small>{description}</small></span>
              </button>
            ))}
          </fieldset>
          <label className="study-topic">What would you like to study?
            <input maxLength={300} value={topic} disabled={loading}
              placeholder={hasContext ? 'Optional — use this chat, or enter a topic' : 'e.g. Photosynthesis, fractions, or World War II'}
              onChange={(event) => setTopic(event.target.value)} />
          </label>
          {hasContext && <p className="study-context">Nova can use the current conversation and its attached documents.</p>}
          {error && <p className="account-error" role="alert">{error}</p>}
          <footer className="study-footer">
            <button type="button" className="account-link" onClick={onClose}>Cancel</button>
            <button type="button" className="new-chat" disabled={loading || (!topic.trim() && !hasContext)}
              onClick={generate}>{loading ? 'Creating study set…' : 'Create study set'}</button>
          </footer>
        </>
      ) : completed ? (
        <section className="study-complete" aria-live="polite">
          <span className="study-complete-icon"><FiCheck aria-hidden="true" /></span>
          <h3>Study session complete</h3>
          <p>{format === 'quiz'
            ? `You got ${Object.values(answersCorrect).filter(Boolean).length} of ${items.length} questions right.`
            : `You worked through all ${items.length} ${format === 'steps' ? 'steps' : 'cards'}.`}</p>
          <div className="study-footer">
            <button type="button" className="account-link" onClick={onClose}>Done</button>
            <button type="button" className="new-chat" onClick={restart}><FiRefreshCw /> Study again</button>
          </div>
        </section>
      ) : (
        <section className="study-session" aria-live="polite">
          <div className="study-progress">
            <span>{format === 'quiz' ? 'Question' : format === 'steps' ? 'Step' : 'Card'} {index + 1} of {items.length}</span>
            <span className="study-progress-track" aria-hidden="true">
              <span style={{ width: `${((index + 1) / items.length) * 100}%` }} />
            </span>
          </div>

          {format === 'flashcards' && (
            <div className="study-card">
              <span className="study-card-label">FRONT</span>
              <h3>{current.question}</h3>
              <label className="study-answer">Think of your answer
                <textarea rows={2} value={answer} disabled={revealed}
                  placeholder="Type an answer, or think it through…"
                  onChange={(event) => setAnswer(event.target.value)} />
              </label>
              {revealed ? (
                <div className="study-revealed"><span className="study-card-label">ANSWER</span><p>{current.answer}</p></div>
              ) : (
                <button type="button" className="new-chat study-reveal" onClick={() => setRevealed(true)}>
                  Reveal answer
                </button>
              )}
            </div>
          )}

          {format === 'quiz' && (
            <div className="study-card">
              <span className="study-card-label">YOUR TURN</span>
              <h3>{current.question}</h3>
              <fieldset className="study-options" disabled={revealed}>
                <legend className="screen-reader-text">Choose your answer</legend>
                {current.options.map((option) => (
                  <label key={option} className={`study-option${revealed && option === current.answer ? ' correct' : ''}${revealed && answer === option && option !== current.answer ? ' incorrect' : ''}`}>
                    <input type="radio" name="study-answer" value={option} checked={answer === option}
                      onChange={() => setAnswer(option)} />
                    <span>{option}</span>
                  </label>
                ))}
              </fieldset>
              {revealed && <div className={`study-feedback${answer === current.answer ? ' correct' : ' incorrect'}`} role="status">
                <strong>{answer === current.answer ? 'Correct!' : 'Not quite.'}</strong> {current.explanation}
              </div>}
              {!revealed && <button type="button" className="new-chat study-reveal" disabled={!answer} onClick={reveal}>
                Check answer
              </button>}
            </div>
          )}

          {format === 'steps' && (
            <div className="study-card">
              <span className="study-card-label">STEP {index + 1}</span>
              <h3>{current.title}</h3>
              <p className="study-explanation">{current.explanation}</p>
              <div className="study-check">
                <strong>Check your understanding</strong>
                <p>{current.checkQuestion}</p>
                <label className="study-answer">Your answer
                  <textarea rows={2} value={answer} disabled={revealed}
                    placeholder="Try answering before you reveal it…"
                    onChange={(event) => setAnswer(event.target.value)} />
                </label>
                {revealed && <div className="study-revealed"><span className="study-card-label">SUGGESTED ANSWER</span><p>{current.answer}</p></div>}
                {!revealed && <button type="button" className="account-link" onClick={() => setRevealed(true)}>Reveal answer</button>}
              </div>
            </div>
          )}

          <footer className="study-footer">
            {index > 0 ? (
              <button type="button" className="account-link study-previous" onClick={() => {
                setIndex((value) => value - 1);
                setAnswer('');
                setRevealed(false);
              }}><FiChevronLeft /> Previous</button>
            ) : <span />}
            {revealed && <button type="button" className="new-chat" onClick={moveNext}>
              {index === items.length - 1 ? 'Finish' : 'Next'} <FiChevronRight />
            </button>}
          </footer>
        </section>
      )}
    </dialog>
  );
}
