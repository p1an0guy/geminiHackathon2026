import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useInterview } from '../context/InterviewContext';
import { getRandomProblem } from '../services/problemLoader';
import type { Difficulty, Topic, SupportedLanguage, InterviewerStyle } from '../types';

const DIFFICULTIES: { value: Difficulty | ''; label: string }[] = [
  { value: '', label: 'Any difficulty' },
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];

const TOPICS: { value: Topic | ''; label: string }[] = [
  { value: '', label: 'Any topic' },
  { value: 'arrays', label: 'Arrays' },
  { value: 'two-pointers', label: 'Two Pointers' },
  { value: 'sliding-window', label: 'Sliding Window' },
  { value: 'binary-search', label: 'Binary Search' },
  { value: 'graphs', label: 'Graphs' },
  { value: 'dynamic-programming', label: 'Dynamic Programming' },
];

const LANGUAGES: { value: SupportedLanguage; label: string }[] = [
  { value: 'python', label: 'Python' },
  { value: 'javascript', label: 'JavaScript' },
];

const STYLES: { value: InterviewerStyle; label: string; desc: string }[] = [
  { value: 'neutral', label: 'Neutral', desc: 'Balanced and professional' },
  { value: 'big_tech', label: 'Big Tech', desc: 'Rigorous, FAANG-style pressure' },
  { value: 'supportive', label: 'Supportive', desc: 'Encouraging and patient' },
];

export default function SetupScreen() {
  const { signOut } = useAuth();
  const { dispatch } = useInterview();
  const navigate = useNavigate();

  const [difficulty, setDifficulty] = useState<Difficulty | ''>('');
  const [topic, setTopic] = useState<Topic | ''>('');
  const [language, setLanguage] = useState<SupportedLanguage>('python');
  const [style, setStyle] = useState<InterviewerStyle>('neutral');
  const [error, setError] = useState('');

  const handleStart = () => {
    setError('');
    const problem = getRandomProblem({
      difficulty: difficulty || undefined,
      topic: topic || undefined,
    });
    if (!problem) {
      setError('No problems match these filters. Try different options.');
      return;
    }
    dispatch({ type: 'RESET' });
    dispatch({ type: 'SET_PROBLEM', problem });
    dispatch({ type: 'SET_LANGUAGE', language });
    dispatch({ type: 'SET_INTERVIEWER_STYLE', style });
    navigate('/pre-interview');
  };

  return (
    <div className="screen-center">
      <div className="noise-overlay" />
      <div style={{ width: '100%', maxWidth: 520 }}>
        <div className="fade-in" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '2rem' }}>
          <div>
            <h1>Configure</h1>
            <p style={{ marginTop: '0.25rem', fontSize: '0.85rem' }}>Set up your mock interview session</p>
          </div>
          <button className="btn-ghost" onClick={signOut}>Log out</button>
        </div>

        <div className="card fade-in fade-in-delay-1" style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {/* Two-column row */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <label>Difficulty</label>
              <select value={difficulty} onChange={e => setDifficulty(e.target.value as Difficulty | '')}>
                {DIFFICULTIES.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}
              </select>
            </div>
            <div>
              <label>Topic</label>
              <select value={topic} onChange={e => setTopic(e.target.value as Topic | '')}>
                {TOPICS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label>Language</label>
            <select value={language} onChange={e => setLanguage(e.target.value as SupportedLanguage)}>
              {LANGUAGES.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
            </select>
          </div>

          {/* Interviewer style — radio cards */}
          <div>
            <label>Interviewer Style</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
              {STYLES.map(s => (
                <button
                  key={s.value}
                  type="button"
                  onClick={() => setStyle(s.value)}
                  style={{
                    background: style === s.value ? 'var(--accent-dim)' : 'var(--bg-root)',
                    border: style === s.value ? '1px solid var(--accent)' : '1px solid var(--border)',
                    borderRadius: 'var(--radius-md)',
                    padding: '0.75rem',
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s',
                  }}
                >
                  <div style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.85rem',
                    fontWeight: 600,
                    color: style === s.value ? 'var(--accent)' : 'var(--text-primary)',
                    marginBottom: '0.2rem',
                  }}>
                    {s.label}
                  </div>
                  <div style={{
                    fontSize: '0.75rem',
                    color: 'var(--text-muted)',
                    lineHeight: 1.4,
                  }}>
                    {s.desc}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div style={{
              background: 'var(--error-dim)',
              border: '1px solid rgba(239, 68, 68, 0.2)',
              borderRadius: 'var(--radius-sm)',
              padding: '0.5rem 0.75rem',
              color: 'var(--error)',
              fontFamily: 'var(--font-mono)',
              fontSize: '0.8rem',
            }}>
              {error}
            </div>
          )}

          <button className="btn-primary" onClick={handleStart} style={{ width: '100%' }}>
            Start Interview
          </button>
        </div>
      </div>
    </div>
  );
}
