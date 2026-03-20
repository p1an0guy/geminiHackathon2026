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
  { value: 'java', label: 'Java' },
  { value: 'cpp', label: 'C++' },
];

const STYLES: { value: InterviewerStyle; label: string }[] = [
  { value: 'neutral', label: 'Neutral' },
  { value: 'big_tech', label: 'Big Tech' },
  { value: 'supportive', label: 'Supportive' },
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
    <div>
      <h1>Interview Setup</h1>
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
      <div>
        <label>Language</label>
        <select value={language} onChange={e => setLanguage(e.target.value as SupportedLanguage)}>
          {LANGUAGES.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
      </div>
      <div>
        <label>Interviewer Style</label>
        <select value={style} onChange={e => setStyle(e.target.value as InterviewerStyle)}>
          {STYLES.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
        </select>
      </div>
      {error && <p>{error}</p>}
      <button onClick={handleStart}>Start Interview</button>
      <button onClick={signOut}>Log out</button>
    </div>
  );
}
