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
  const diffClass = problem.difficulty === 'easy' ? 'badge-easy' : problem.difficulty === 'medium' ? 'badge-medium' : 'badge-hard';

  return (
    <div className="screen-center">
      <div className="noise-overlay" />
      <div style={{ width: '100%', maxWidth: 640 }}>
        <div className="fade-in" style={{ marginBottom: '1.5rem' }}>
          <button className="btn-ghost" onClick={() => navigate('/setup')} style={{ marginBottom: '1rem' }}>
            &larr; Back to Setup
          </button>
          <h1>{problem.title}</h1>
          <div style={{ display: 'flex', gap: '0.5rem', marginTop: '0.75rem' }}>
            <span className={`badge ${diffClass}`}>{problem.difficulty}</span>
            <span className="badge badge-topic">{problem.topic}</span>
          </div>
        </div>

        <div className="card fade-in fade-in-delay-1" style={{ marginBottom: '1.25rem' }}>
          <div>{problem.description.split('\n').map((line, i) => <p key={i} style={{ margin: '0.25rem 0' }}>{line}</p>)}</div>

          <div style={{ marginTop: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {problem.examples.map((ex, i) => (
              <div key={i}>
                <h4 style={{ marginBottom: '0.4rem' }}>Example {i + 1}</h4>
                <pre>Input: {ex.input}{'\n'}Output: {ex.output}{ex.explanation ? `\nExplanation: ${ex.explanation}` : ''}</pre>
              </div>
            ))}
          </div>
        </div>

        {/* Mic status */}
        <div className="card-sm fade-in fade-in-delay-2" style={{ marginBottom: '1.25rem', display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div className={`voice-dot ${micStatus === 'granted' ? 'voice-dot-listening' : micStatus === 'denied' ? 'voice-dot-idle' : 'voice-dot-processing'}`} />
          <div>
            {micStatus === 'pending' && <span style={{ color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>Checking microphone access...</span>}
            {micStatus === 'denied' && <span style={{ color: 'var(--error)', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>Microphone access required. Please allow mic access and refresh.</span>}
            {micStatus === 'granted' && <span style={{ color: 'var(--accent)', fontFamily: 'var(--font-mono)', fontSize: '0.85rem' }}>Microphone ready</span>}
          </div>
        </div>

        <div className="fade-in fade-in-delay-3">
          <button className="btn-primary" onClick={() => navigate('/interview')} disabled={micStatus !== 'granted'} style={{ width: '100%' }}>
            Start Interview
          </button>
        </div>
      </div>
    </div>
  );
}
