import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useInterview } from '../context/InterviewContext';
import { getChatReply } from '../services/gemini';
import type { TechnicalFeedback } from '../types';

const SCORE_CATEGORIES: { key: keyof TechnicalFeedback; label: string }[] = [
  { key: 'correctness', label: 'Correctness' },
  { key: 'time_complexity', label: 'Time Complexity' },
  { key: 'space_complexity', label: 'Space Complexity' },
  { key: 'code_quality', label: 'Code Quality' },
  { key: 'communication', label: 'Communication' },
  { key: 'problem_solving_approach', label: 'Problem Solving' },
];

function scoreColor(score: number): string {
  if (score >= 70) return 'var(--success)';
  if (score >= 40) return 'var(--warning)';
  return 'var(--error)';
}

function ScoreBar({ score }: { score: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
      <div className="score-bar-track">
        <div className="score-bar-fill" style={{ width: `${score}%`, background: scoreColor(score) }} />
      </div>
      <span style={{
        fontFamily: 'var(--font-mono)',
        fontSize: '0.85rem',
        fontWeight: 600,
        color: scoreColor(score),
        minWidth: 32,
        textAlign: 'right',
      }}>
        {score}
      </span>
    </div>
  );
}

export default function FeedbackScreen() {
  const { state, dispatch } = useInterview();
  const navigate = useNavigate();
  const feedback = state.feedback!;
  const problem = state.problem!;

  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, chatLoading]);

  const handleSend = async () => {
    const text = chatInput.trim();
    if (!text || chatLoading) return;
    const newMessages = [...chatMessages, { role: 'user' as const, content: text }];
    setChatMessages(newMessages);
    setChatInput('');
    setChatLoading(true);
    try {
      const { reply } = await getChatReply(newMessages, {
        problemTitle: problem.title,
        finalCode: state.code,
        feedback,
        transcript: state.turns,
      });
      setChatMessages(prev => [...prev, { role: 'assistant', content: reply }]);
    } catch {
      setChatMessages(prev => [...prev, { role: 'assistant', content: 'Sorry, something went wrong.' }]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleNewInterview = () => {
    dispatch({ type: 'RESET' });
    navigate('/setup');
  };

  const overallColor = scoreColor(feedback.overall_score);

  return (
    <div className="screen" style={{ overflow: 'auto' }}>
      <div className="noise-overlay" />
      <div style={{ maxWidth: 800, margin: '0 auto', padding: '2.5rem 2rem' }}>
        {/* Header */}
        <div className="fade-in" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '2rem' }}>
          <div>
            <h1>Feedback</h1>
            <p style={{ marginTop: '0.25rem', fontSize: '0.85rem' }}>
              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{problem.title}</span>
              <span style={{ color: 'var(--text-muted)', margin: '0 0.5rem' }}>/</span>
              <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.8rem' }}>{state.language}</span>
            </p>
          </div>
          <button className="btn-secondary" onClick={handleNewInterview}>New Interview</button>
        </div>

        {/* Overall score hero */}
        <div className="card fade-in fade-in-delay-1" style={{ textAlign: 'center', marginBottom: '1.5rem', padding: '2rem' }}>
          <div style={{
            fontSize: '4rem',
            fontFamily: 'var(--font-mono)',
            fontWeight: 700,
            color: overallColor,
            lineHeight: 1,
          }}>
            {feedback.overall_score}
          </div>
          <div style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '0.75rem',
            color: 'var(--text-muted)',
            textTransform: 'uppercase',
            letterSpacing: '0.1em',
            marginTop: '0.5rem',
          }}>
            Overall Score
          </div>
        </div>

        {/* Category scores */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1.5rem' }}>
          {SCORE_CATEGORIES.map(({ key, label }, i) => (
            <div key={key} className={`card-sm fade-in fade-in-delay-${Math.min(i + 2, 6)}`}>
              <div style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.75rem',
                color: 'var(--text-muted)',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                marginBottom: '0.5rem',
              }}>
                {label}
              </div>
              <ScoreBar score={feedback[key] as number} />
            </div>
          ))}
        </div>

        {/* Summary */}
        <div className="card fade-in fade-in-delay-3" style={{ marginBottom: '1rem' }}>
          <h3 style={{ marginBottom: '0.5rem' }}>Summary</h3>
          <p>{feedback.summary}</p>
        </div>

        {/* Big O */}
        <div className="card fade-in fade-in-delay-4" style={{ marginBottom: '1rem' }}>
          <h3 style={{ marginBottom: '0.5rem' }}>Complexity Analysis</h3>
          <p style={{ fontFamily: 'var(--font-mono)', fontSize: '0.88rem' }}>{feedback.big_o_analysis}</p>
        </div>

        {/* Best / worst */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1.5rem' }}>
          <div className="fade-in fade-in-delay-5" style={{
            background: 'var(--bg-surface)',
            border: '1px solid rgba(34, 197, 94, 0.15)',
            borderRadius: 'var(--radius-md)',
            padding: '1rem',
          }}>
            <h4 style={{ color: 'var(--success)', marginBottom: '0.5rem' }}>What went well</h4>
            <blockquote>{feedback.best_part_quote}</blockquote>
            <p style={{ marginTop: '0.5rem', fontSize: '0.88rem' }}>{feedback.best_part_explanation}</p>
          </div>
          <div className="fade-in fade-in-delay-6" style={{
            background: 'var(--bg-surface)',
            border: '1px solid rgba(239, 68, 68, 0.15)',
            borderRadius: 'var(--radius-md)',
            padding: '1rem',
          }}>
            <h4 style={{ color: 'var(--error)', marginBottom: '0.5rem' }}>Needs improvement</h4>
            <blockquote>{feedback.worst_part_quote}</blockquote>
            <p style={{ marginTop: '0.5rem', fontSize: '0.88rem' }}>{feedback.worst_part_explanation}</p>
          </div>
        </div>

        {/* Coaching chat */}
        <div className="card fade-in fade-in-delay-6">
          <h3 style={{ marginBottom: '0.75rem' }}>Ask your coach</h3>
          <div style={{
            height: 280,
            overflowY: 'auto',
            marginBottom: '0.75rem',
            padding: '0.5rem',
            background: 'var(--bg-root)',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border)',
          }}>
            {chatMessages.length === 0 && (
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', padding: '0.5rem' }}>
                Ask anything about your performance, the solution, or how to improve.
              </p>
            )}
            {chatMessages.map((m, i) => (
              <div key={i} style={{ marginBottom: '0.5rem', textAlign: m.role === 'user' ? 'right' : 'left' }}>
                <span style={{
                  display: 'inline-block',
                  padding: '0.5rem 0.85rem',
                  borderRadius: 'var(--radius-md)',
                  background: m.role === 'user' ? 'var(--accent-dim)' : 'var(--bg-elevated)',
                  color: m.role === 'user' ? 'var(--accent)' : 'var(--text-primary)',
                  maxWidth: '80%',
                  fontSize: '0.88rem',
                  lineHeight: 1.5,
                  textAlign: 'left',
                  border: m.role === 'user' ? '1px solid var(--border-accent)' : '1px solid var(--border)',
                }}>
                  {m.content}
                </span>
              </div>
            ))}
            {chatLoading && (
              <div style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', padding: '0.25rem 0.5rem' }}>
                Thinking...
              </div>
            )}
            <div ref={chatEndRef} />
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <input
              type="text"
              value={chatInput}
              onChange={e => setChatInput(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && handleSend()}
              placeholder="Ask a question..."
              disabled={chatLoading}
              style={{ flex: 1 }}
            />
            <button className="btn-primary" onClick={handleSend} disabled={chatLoading || !chatInput.trim()} style={{ padding: '0.6rem 1.25rem' }}>
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
