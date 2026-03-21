import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import { useMicVAD } from '@ricky0123/vad-react';
import { useInterview } from '../context/InterviewContext';
import { useAuth } from '../context/AuthContext';
import { executeCode } from '../services/judge0';
import { transcribeAudio, getInterviewerReply, playTTS, getFeedback } from '../services/gemini';
import { saveSession } from '../services/supabase';
import type { ExecutionResult } from '../types';

const MONACO_LANGUAGE: Record<string, string> = {
  python: 'python',
  javascript: 'javascript',
  java: 'java',
  cpp: 'cpp',
};

function float32ToWav(samples: Float32Array): Blob {
  const sampleRate = 16000;
  const numChannels = 1;
  const bitsPerSample = 16;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const byteRate = sampleRate * blockAlign;
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }
  return new Blob([buffer], { type: 'audio/wav' });
}

interface VadListenerProps {
  onSpeechStart: () => void;
  onSpeechEnd: (audio: Float32Array) => void;
}
function VadListener({ onSpeechStart, onSpeechEnd }: VadListenerProps) {
  useMicVAD({ startOnLoad: true, onSpeechStart, onSpeechEnd });
  return null;
}

function getVoiceDotClass(voiceStatus: string): string {
  if (voiceStatus.includes('Listening')) return 'voice-dot-listening';
  if (voiceStatus.includes('Recording')) return 'voice-dot-recording';
  if (voiceStatus.includes('Transcribing') || voiceStatus.includes('thinking')) return 'voice-dot-processing';
  if (voiceStatus.includes('speaking')) return 'voice-dot-speaking';
  return 'voice-dot-idle';
}

export default function InterviewScreen() {
  const { state, dispatch } = useInterview();
  const { user } = useAuth();
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState('');
  const [results, setResults] = useState<ExecutionResult[]>([]);
  const [voiceStatus, setVoiceStatus] = useState<string>('Initializing...');
  const [vadEnabled, setVadEnabled] = useState(false);
  const introPlayedRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const startTimeRef = useRef(Date.now());
  const turnTokenRef = useRef(0);

  const navigate = useNavigate();
  const [submitPhase, setSubmitPhase] = useState<'idle' | 'executing' | 'scoring' | 'error'>('idle');
  const [submitError, setSubmitError] = useState('');
  const [pendingResults, setPendingResults] = useState<ExecutionResult[] | null>(null);

  const problem = state.problem!;

  useEffect(() => {
    if (introPlayedRef.current) return;
    introPlayedRef.current = true;
    const intro = `Welcome. Today you'll be solving ${problem.title}. ${problem.description.slice(0, 200)}. Let's begin. Walk me through your approach.`;
    turnTokenRef.current += 1;
    dispatch({ type: 'SET_TTS_PLAYING', value: true });
    setVadEnabled(false);
    setVoiceStatus('Interviewer speaking...');
    playTTS(intro, state.interviewerStyle)
      .catch(() => {})
      .finally(() => {
        dispatch({ type: 'SET_TTS_PLAYING', value: false });
        dispatch({ type: 'ADD_TURN', turn: { role: 'interviewer', text: intro, timestamp: Date.now() } });
        setVoiceStatus('Listening...');
        setVadEnabled(true);
      });
  }, [problem, state.interviewerStyle, dispatch]);

  const handleSpeechStart = () => {
    const s = stateRef.current;
    if (s.isTTSPlaying || s.isTranscribing || s.isInterviewerThinking) return;
    dispatch({ type: 'SET_RECORDING', value: true });
  };

  const handleSpeechEnd = async (audio: Float32Array) => {
    const s = stateRef.current;
    if (s.isTTSPlaying || s.isTranscribing || s.isInterviewerThinking) return;

    const myToken = turnTokenRef.current;

    dispatch({ type: 'SET_RECORDING', value: false });
    dispatch({ type: 'SET_TRANSCRIBING', value: true });
    setVadEnabled(false);
    setVoiceStatus('Transcribing...');

    try {
      const wavBlob = float32ToWav(audio);
      const transcript = await transcribeAudio(wavBlob);

      if (turnTokenRef.current !== myToken) return;

      if (!transcript.trim()) {
        dispatch({ type: 'SET_TRANSCRIBING', value: false });
        setVoiceStatus('Listening...');
        setVadEnabled(true);
        return;
      }

      const userTurn = { role: 'user' as const, text: transcript, timestamp: Date.now() };
      dispatch({ type: 'ADD_TURN', turn: userTurn });
      dispatch({ type: 'SET_TRANSCRIBING', value: false });
      dispatch({ type: 'SET_INTERVIEWER_THINKING', value: true });
      setVoiceStatus('Interviewer thinking...');

      const allTurns = [...stateRef.current.turns, userTurn];
      const reply = await getInterviewerReply(
        problem.title,
        problem.description,
        stateRef.current.language,
        stateRef.current.interviewerStyle,
        allTurns,
        stateRef.current.code
      );

      if (turnTokenRef.current !== myToken) return;

      dispatch({ type: 'ADD_TURN', turn: { role: 'interviewer', text: reply, timestamp: Date.now() } });
      dispatch({ type: 'SET_INTERVIEWER_THINKING', value: false });

      turnTokenRef.current += 1;
      dispatch({ type: 'SET_TTS_PLAYING', value: true });
      setVoiceStatus('Interviewer speaking...');

      await playTTS(reply, stateRef.current.interviewerStyle).catch(() => {});
    } catch {
      dispatch({ type: 'SET_RECORDING', value: false });
      dispatch({ type: 'SET_TRANSCRIBING', value: false });
      dispatch({ type: 'SET_INTERVIEWER_THINKING', value: false });
      setVoiceStatus('Error. Listening...');
    } finally {
      dispatch({ type: 'SET_TTS_PLAYING', value: false });
      setVoiceStatus('Listening...');
      setVadEnabled(true);
    }
  };

  const handleRun = async () => {
    setRunning(true);
    setRunError('');
    try {
      const res = await executeCode(state.code, state.language, problem.id, 'run');
      setResults(res);
      dispatch({ type: 'SET_EXECUTION_RESULTS', results: res });
    } catch (e) {
      setRunError(e instanceof Error ? e.message : 'Execution failed');
    } finally {
      setRunning(false);
    }
  };

  const scoreFeedback = async (execResults: ExecutionResult[]) => {
    setSubmitPhase('scoring');
    try {
      const feedback = await getFeedback(
        problem.title,
        problem.description,
        stateRef.current.language,
        stateRef.current.code,
        stateRef.current.turns,
        execResults
      );
      dispatch({ type: 'SET_FEEDBACK', feedback });
      if (user) {
        saveSession({
          user_id: user.id,
          problem_id: problem.id,
          language: stateRef.current.language,
          interviewer_style: stateRef.current.interviewerStyle,
          final_code: stateRef.current.code,
          transcript: stateRef.current.turns,
          execution_results: execResults,
          feedback,
          duration_seconds: Math.floor((Date.now() - startTimeRef.current) / 1000),
        }).catch(() => {});
      }
      setSubmitPhase('idle');
      navigate('/feedback');
    } catch {
      setSubmitPhase('error');
      setSubmitError('Feedback generation failed.');
    }
  };

  const handleSubmit = async () => {
    setSubmitPhase('executing');
    setSubmitError('');
    setPendingResults(null);
    let execResults: ExecutionResult[];
    try {
      execResults = await executeCode(state.code, state.language, problem.id, 'submit');
      dispatch({ type: 'SET_EXECUTION_RESULTS', results: execResults });
      setPendingResults(execResults);
    } catch (e) {
      setSubmitPhase('error');
      setSubmitError(e instanceof Error ? e.message : 'Execution failed. Try again.');
      return;
    }
    await scoreFeedback(execResults);
  };

  const diffClass = problem.difficulty === 'easy' ? 'badge-easy' : problem.difficulty === 'medium' ? 'badge-medium' : 'badge-hard';

  return (
    <div className="screen" style={{ background: 'var(--bg-root)' }}>
      {vadEnabled && (
        <VadListener
          key={vadEnabled ? 'on' : 'off'}
          onSpeechStart={handleSpeechStart}
          onSpeechEnd={handleSpeechEnd}
        />
      )}

      {/* Voice bar */}
      <div className="voice-bar">
        <div className={`voice-dot ${getVoiceDotClass(voiceStatus)}`} />
        <span>{voiceStatus}</span>
      </div>

      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* Left pane: problem + transcript */}
        <div style={{
          width: '38%',
          overflowY: 'auto',
          padding: '1.25rem',
          borderRight: '1px solid var(--border)',
          background: 'var(--bg-surface)',
        }}>
          <h2 style={{ marginBottom: '0.5rem' }}>{problem.title}</h2>
          <div style={{ display: 'flex', gap: '0.4rem', marginBottom: '1rem' }}>
            <span className={`badge ${diffClass}`}>{problem.difficulty}</span>
            <span className="badge badge-topic">{problem.topic}</span>
          </div>

          <div style={{ marginBottom: '1rem' }}>
            {problem.description.split('\n').map((line, i) => <p key={i} style={{ margin: '0.2rem 0', fontSize: '0.88rem' }}>{line}</p>)}
          </div>

          {problem.examples.map((ex, i) => (
            <div key={i} style={{ marginBottom: '0.75rem' }}>
              <h4 style={{ marginBottom: '0.3rem' }}>Example {i + 1}</h4>
              <pre>Input: {ex.input}{'\n'}Output: {ex.output}{ex.explanation ? `\nExplanation: ${ex.explanation}` : ''}</pre>
            </div>
          ))}

          <div style={{ marginBottom: '0.75rem' }}>
            <h4 style={{ marginBottom: '0.3rem' }}>Constraints</h4>
            <ul style={{ paddingLeft: '1.25rem', color: 'var(--text-muted)', fontSize: '0.85rem' }}>
              {problem.constraints.map((c, i) => <li key={i} style={{ marginBottom: '0.15rem' }}>{c}</li>)}
            </ul>
          </div>

          {state.turns.length > 0 && (
            <>
              <div className="divider" />
              <h4 style={{ marginBottom: '0.5rem' }}>Transcript</h4>
              {state.turns.map((t, i) => (
                <div key={i} style={{ marginBottom: '0.6rem' }}>
                  <span style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.75rem',
                    fontWeight: 600,
                    color: t.role === 'interviewer' ? 'var(--accent)' : 'var(--text-secondary)',
                    textTransform: 'uppercase',
                    letterSpacing: '0.04em',
                  }}>
                    {t.role === 'interviewer' ? 'Interviewer' : 'You'}
                  </span>
                  <p style={{ fontSize: '0.85rem', marginTop: '0.15rem' }}>{t.text}</p>
                </div>
              ))}
            </>
          )}
        </div>

        {/* Right pane: editor + controls + results */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: 'var(--bg-root)' }}>
          {/* Toolbar */}
          <div style={{
            padding: '0.5rem 1rem',
            borderBottom: '1px solid var(--border)',
            display: 'flex',
            gap: '0.5rem',
            alignItems: 'center',
            background: 'var(--bg-surface)',
          }}>
            <button className="btn-secondary" onClick={handleRun} disabled={running} style={{ padding: '0.4rem 1rem' }}>
              {running ? 'Running...' : 'Run'}
            </button>
            <button
              className="btn-primary"
              onClick={handleSubmit}
              disabled={submitPhase === 'executing' || submitPhase === 'scoring' || running}
              style={{ padding: '0.4rem 1rem' }}
            >
              {submitPhase === 'executing' ? 'Running tests...' : submitPhase === 'scoring' ? 'Scoring...' : 'Submit'}
            </button>
            {submitPhase === 'error' && (
              <span style={{ color: 'var(--error)', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', marginLeft: '0.5rem' }}>
                {submitError}
                {pendingResults && (
                  <button className="btn-danger" onClick={() => scoreFeedback(pendingResults)} style={{ marginLeft: '0.5rem', padding: '0.3rem 0.8rem', fontSize: '0.75rem' }}>
                    Retry Feedback
                  </button>
                )}
              </span>
            )}
            <span style={{ marginLeft: 'auto', fontFamily: 'var(--font-mono)', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
              {state.language}
            </span>
          </div>

          {/* Editor */}
          <div style={{ flex: 1 }}>
            <Editor
              height="100%"
              language={MONACO_LANGUAGE[state.language]}
              value={state.code}
              onChange={val => dispatch({ type: 'SET_CODE', code: val ?? '' })}
              theme="vs-dark"
              options={{ minimap: { enabled: false }, fontSize: 14, fontFamily: 'JetBrains Mono, monospace', padding: { top: 12 } }}
            />
          </div>

          {/* Results panel */}
          <div style={{
            height: '180px',
            overflowY: 'auto',
            padding: '0.75rem 1rem',
            borderTop: '1px solid var(--border)',
            background: 'var(--bg-surface)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.8rem',
          }}>
            {!runError && results.length === 0 && (
              <span style={{ color: 'var(--text-muted)' }}>Run your code to see test results</span>
            )}
            {runError && <p style={{ color: 'var(--error)' }}>{runError}</p>}
            {results.map((r, i) => (
              <div key={i} style={{ marginBottom: '0.4rem', color: r.passed ? 'var(--success)' : 'var(--error)' }}>
                Test {i + 1}: {r.passed ? 'PASS' : r.status === 'compile_error' ? 'Compile Error' : r.status === 'runtime_error' ? 'Runtime Error' : 'FAIL'}
                {r.stderr && <pre style={{ fontSize: '0.75rem', marginTop: '0.2rem' }}>{r.stderr}</pre>}
                {!r.passed && r.stdout && r.status === 'fail' && <pre style={{ fontSize: '0.75rem', marginTop: '0.2rem' }}>{r.stdout}</pre>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
