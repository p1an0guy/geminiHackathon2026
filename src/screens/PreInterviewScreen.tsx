import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useInterview } from '../context/InterviewContext';

export default function PreInterviewScreen() {
  const { state } = useInterview();
  const navigate = useNavigate();
  const [micStatus, setMicStatus] = useState<'pending' | 'granted' | 'denied'>('pending');

  useEffect(() => {
    navigator.mediaDevices
      .getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      .then(stream => {
        stream.getTracks().forEach(t => t.stop());
        setMicStatus('granted');
      })
      .catch(() => setMicStatus('denied'));
  }, []);

  const problem = state.problem!;

  return (
    <div>
      <h1>{problem.title}</h1>
      <p><strong>Difficulty:</strong> {problem.difficulty} | <strong>Topic:</strong> {problem.topic}</p>
      <div>{problem.description.split('\n').map((line, i) => <p key={i} style={{ margin: '0.25rem 0' }}>{line}</p>)}</div>
      {problem.examples.map((ex, i) => (
        <div key={i}>
          <strong>Example {i + 1}:</strong>
          <pre>Input: {ex.input}{'\n'}Output: {ex.output}{ex.explanation ? `\nExplanation: ${ex.explanation}` : ''}</pre>
        </div>
      ))}
      <div>
        {micStatus === 'pending' && <p>Checking microphone access...</p>}
        {micStatus === 'denied' && <p style={{ color: 'red' }}>Microphone access required. Please allow mic access and refresh.</p>}
        {micStatus === 'granted' && <p style={{ color: 'green' }}>Microphone ready.</p>}
      </div>
      <button onClick={() => navigate('/interview')} disabled={micStatus !== 'granted'}>
        Start Interview
      </button>
      <button onClick={() => navigate('/setup')}>Back to Setup</button>
    </div>
  );
}
