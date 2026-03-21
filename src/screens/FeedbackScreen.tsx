import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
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

function ScoreBar({ score }: { score: number }) {
  const color = score >= 70 ? 'green' : score >= 40 ? 'orange' : 'red';
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
      <div style={{ flex: 1, background: '#eee', borderRadius: 4, height: 8 }}>
        <div style={{ width: `${score}%`, background: color, height: '100%', borderRadius: 4 }} />
      </div>
      <span style={{ minWidth: 32, textAlign: 'right' }}>{score}</span>
    </div>
  );
}

export default function FeedbackScreen() {
  const { state, dispatch } = useInterview();
  const navigate = useNavigate();
  const location = useLocation();
  const saveError = (location.state as { saveError?: string } | null)?.saveError ?? null;
  const feedback = state.feedback!;
  const problem = state.problem!;

  const [chatMessages, setChatMessages] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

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

  return (
    <div style={{ maxWidth: 800, margin: '0 auto', padding: '2rem' }}>
      {saveError && (
        <div style={{ background: '#fff3cd', padding: '0.5rem 1rem', color: '#856404', marginBottom: '1rem', borderRadius: 4 }}>
          {saveError}
        </div>
      )}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h1>Interview Feedback</h1>
        <button onClick={handleNewInterview}>New Interview</button>
      </div>
      <p><strong>{problem.title}</strong> · {state.language}</p>

      {/* Overall score */}
      <div style={{ textAlign: 'center', margin: '1.5rem 0' }}>
        <div style={{ fontSize: '3rem', fontWeight: 'bold' }}>{feedback.overall_score}</div>
        <div>Overall Score</div>
      </div>

      {/* Category scores */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
        {SCORE_CATEGORIES.map(({ key, label }) => (
          <div key={key} style={{ padding: '0.75rem', border: '1px solid #ddd', borderRadius: 8 }}>
            <div style={{ marginBottom: '0.25rem' }}>{label}</div>
            <ScoreBar score={feedback[key] as number} />
          </div>
        ))}
      </div>

      {/* Summary */}
      <div style={{ marginBottom: '1rem' }}>
        <h3>Summary</h3>
        <p>{feedback.summary}</p>
      </div>

      {/* Big O */}
      <div style={{ marginBottom: '1rem' }}>
        <h3>Complexity Analysis</h3>
        <p>{feedback.big_o_analysis}</p>
      </div>

      {/* Best / worst */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem', marginBottom: '1.5rem' }}>
        <div style={{ padding: '0.75rem', border: '1px solid #4caf50', borderRadius: 8 }}>
          <h4 style={{ color: 'green' }}>What went well</h4>
          <blockquote style={{ fontStyle: 'italic' }}>"{feedback.best_part_quote}"</blockquote>
          <p>{feedback.best_part_explanation}</p>
        </div>
        <div style={{ padding: '0.75rem', border: '1px solid #f44336', borderRadius: 8 }}>
          <h4 style={{ color: 'red' }}>Needs improvement</h4>
          <blockquote style={{ fontStyle: 'italic' }}>"{feedback.worst_part_quote}"</blockquote>
          <p>{feedback.worst_part_explanation}</p>
        </div>
      </div>

      {/* Coaching chat */}
      <div style={{ border: '1px solid #ddd', borderRadius: 8, padding: '1rem' }}>
        <h3>Ask your coach</h3>
        <div style={{ height: 300, overflowY: 'auto', marginBottom: '0.5rem' }}>
          {chatMessages.length === 0 && (
            <p style={{ color: '#888' }}>Ask anything about your performance, the solution, or how to improve.</p>
          )}
          {chatMessages.map((m, i) => (
            <div key={i} style={{ marginBottom: '0.5rem', textAlign: m.role === 'user' ? 'right' : 'left' }}>
              <span style={{
                display: 'inline-block',
                padding: '0.4rem 0.75rem',
                borderRadius: 12,
                background: m.role === 'user' ? '#0070f3' : '#f0f0f0',
                color: m.role === 'user' ? '#fff' : '#000',
                maxWidth: '80%',
              }}>
                {m.content}
              </span>
            </div>
          ))}
          {chatLoading && <div style={{ color: '#888' }}>Thinking...</div>}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <input
            style={{ flex: 1, padding: '0.5rem', borderRadius: 4, border: '1px solid #ddd' }}
            value={chatInput}
            onChange={e => setChatInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSend()}
            placeholder="Ask a question..."
            disabled={chatLoading}
          />
          <button onClick={handleSend} disabled={chatLoading || !chatInput.trim()}>Send</button>
        </div>
      </div>
    </div>
  );
}
