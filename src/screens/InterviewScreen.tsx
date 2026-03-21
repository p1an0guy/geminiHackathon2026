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

export default function InterviewScreen() {
  const { state, dispatch } = useInterview();
  const { user } = useAuth();
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState('');
  const [results, setResults] = useState<ExecutionResult[]>([]);
  const [voiceStatus, setVoiceStatus] = useState<string>('Initializing...');
  const isTTSPlayingRef = useRef(false);
  const introPlayedRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const startTimeRef = useRef(Date.now());

  const navigate = useNavigate();
  const [submitPhase, setSubmitPhase] = useState<'idle' | 'executing' | 'scoring' | 'error'>('idle');
  const [submitError, setSubmitError] = useState('');
  const [pendingResults, setPendingResults] = useState<ExecutionResult[] | null>(null);

  const problem = state.problem!;

  useEffect(() => {
    if (introPlayedRef.current) return;
    introPlayedRef.current = true;
    const intro = `Welcome. Today you'll be solving ${problem.title}. ${problem.description.slice(0, 200)}. Let's begin. Walk me through your approach.`;
    isTTSPlayingRef.current = true;
    dispatch({ type: 'SET_TTS_PLAYING', value: true });
    setVoiceStatus('Interviewer speaking...');
    playTTS(intro, state.interviewerStyle)
      .catch(() => {})
      .finally(() => {
        isTTSPlayingRef.current = false;
        dispatch({ type: 'SET_TTS_PLAYING', value: false });
        setVoiceStatus('Listening...');
        dispatch({ type: 'ADD_TURN', turn: { role: 'interviewer', text: intro, timestamp: Date.now() } });
      });
  }, [problem, state.interviewerStyle, dispatch]);

  useMicVAD({
    startOnLoad: true,
    onSpeechEnd: async (audio: Float32Array) => {
      const s = stateRef.current;
      if (isTTSPlayingRef.current || s.isTranscribing || s.isInterviewerThinking) return;

      dispatch({ type: 'SET_TRANSCRIBING', value: true });
      setVoiceStatus('Transcribing...');

      try {
        const wavBlob = float32ToWav(audio);
        const transcript = await transcribeAudio(wavBlob);
        if (!transcript.trim()) {
          dispatch({ type: 'SET_TRANSCRIBING', value: false });
          setVoiceStatus('Listening...');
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

        dispatch({ type: 'ADD_TURN', turn: { role: 'interviewer', text: reply, timestamp: Date.now() } });
        dispatch({ type: 'SET_INTERVIEWER_THINKING', value: false });

        isTTSPlayingRef.current = true;
        dispatch({ type: 'SET_TTS_PLAYING', value: true });
        setVoiceStatus('Interviewer speaking...');

        await playTTS(reply, stateRef.current.interviewerStyle).catch(() => {});
      } catch {
        dispatch({ type: 'SET_TRANSCRIBING', value: false });
        dispatch({ type: 'SET_INTERVIEWER_THINKING', value: false });
        setVoiceStatus('Error. Listening...');
      } finally {
        isTTSPlayingRef.current = false;
        dispatch({ type: 'SET_TTS_PLAYING', value: false });
        setVoiceStatus('Listening...');
      }
    },
  });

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
      // Save session to Supabase (non-blocking)
      let sessionSaveFailed = false;
      if (user) {
        try {
          await saveSession({
            user_id: user.id,
            problem_id: problem.id,
            language: stateRef.current.language,
            interviewer_style: stateRef.current.interviewerStyle,
            final_code: stateRef.current.code,
            transcript: stateRef.current.turns,
            execution_results: execResults,
            feedback,
            duration_seconds: Math.floor((Date.now() - startTimeRef.current) / 1000),
          });
        } catch {
          sessionSaveFailed = true;
        }
      }
      setSubmitPhase('idle');
      navigate('/feedback', { state: { saveError: sessionSaveFailed ? 'Session could not be saved.' : null } });
    } catch {
      setSubmitPhase('error');
      setSubmitError('Feedback generation failed.');
    }
  };

  const handleSubmit = async () => {
    setSubmitPhase('executing');
    setSubmitError('');
    setPendingResults(null); // clear stale results before new attempt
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

  return (
    <div style={{ display: 'flex', height: '100vh', flexDirection: 'column' }}>
      {/* Voice bar */}
      <div style={{ padding: '0.5rem 1rem', background: '#1a1a2e', color: '#fff', display: 'flex', alignItems: 'center', gap: '1rem' }}>
        <span>{voiceStatus}</span>
        {state.isTranscribing && <span>🎤 Transcribing...</span>}
        {state.isInterviewerThinking && <span>💭 Thinking...</span>}
        {state.isTTSPlaying && <span>🔊 Speaking...</span>}
      </div>

      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* Left pane: problem */}
        <div style={{ width: '40%', overflowY: 'auto', padding: '1rem', borderRight: '1px solid #ccc' }}>
          <h2>{problem.title}</h2>
          <p><strong>{problem.difficulty}</strong> · {problem.topic}</p>
          <div dangerouslySetInnerHTML={{ __html: problem.description.replace(/\n/g, '<br/>') }} />
          {problem.examples.map((ex, i) => (
            <div key={i}>
              <strong>Example {i + 1}:</strong>
              <pre>Input: {ex.input}{'\n'}Output: {ex.output}{ex.explanation ? `\nExplanation: ${ex.explanation}` : ''}</pre>
            </div>
          ))}
          <div>
            <strong>Constraints:</strong>
            <ul>{problem.constraints.map((c, i) => <li key={i}>{c}</li>)}</ul>
          </div>
          {state.turns.length > 0 && (
            <div style={{ marginTop: '1rem', borderTop: '1px solid #ccc', paddingTop: '0.5rem' }}>
              <strong>Transcript</strong>
              {state.turns.map((t, i) => (
                <div key={i} style={{ marginTop: '0.5rem' }}>
                  <strong>{t.role === 'interviewer' ? 'Interviewer' : 'You'}:</strong> {t.text}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right pane: editor + run */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
          <div style={{ padding: '0.5rem', borderBottom: '1px solid #ccc', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <button onClick={handleRun} disabled={running}>
              {running ? 'Running...' : 'Run'}
            </button>
            <button
              onClick={handleSubmit}
              disabled={submitPhase === 'executing' || submitPhase === 'scoring' || running}
            >
              {submitPhase === 'executing' ? 'Running tests...' : submitPhase === 'scoring' ? 'Scoring...' : 'Submit'}
            </button>
            {submitPhase === 'error' && (
              <span style={{ color: 'red', marginLeft: '0.5rem' }}>
                {submitError}
                {pendingResults && (
                  <button onClick={() => scoreFeedback(pendingResults)} style={{ marginLeft: '0.5rem' }}>
                    Retry Feedback
                  </button>
                )}
              </span>
            )}
            <span>{state.language}</span>
          </div>
          <div style={{ flex: 1 }}>
            <Editor
              height="100%"
              language={MONACO_LANGUAGE[state.language]}
              value={state.code}
              onChange={val => dispatch({ type: 'SET_CODE', code: val ?? '' })}
              options={{ minimap: { enabled: false }, fontSize: 14 }}
            />
          </div>
          <div style={{ height: '200px', overflowY: 'auto', padding: '0.5rem', borderTop: '1px solid #ccc' }}>
            {runError && <p style={{ color: 'red' }}>{runError}</p>}
            {results.map((r, i) => (
              <div key={i} style={{ color: r.passed ? 'green' : 'red' }}>
                Test {i + 1}: {r.passed ? 'PASS' : r.status === 'compile_error' ? 'Compile Error' : r.status === 'runtime_error' ? 'Runtime Error' : 'FAIL'}
                {r.stderr && <pre style={{ fontSize: '0.8em' }}>{r.stderr}</pre>}
                {!r.passed && r.stdout && r.status === 'fail' && <pre style={{ fontSize: '0.8em' }}>{r.stdout}</pre>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
