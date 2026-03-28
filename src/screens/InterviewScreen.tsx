import { useEffect, useRef, useState, useCallback, lazy, Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMicVAD } from '@ricky0123/vad-react';

const Editor = lazy(() => import('@monaco-editor/react'));
import { useInterview } from '../context/InterviewContext';
import { useAuth } from '../context/AuthContext';
import { executeCode } from '../services/judge0';
import { transcribeAudio, getInterviewerReply, playTTS, getFeedback } from '../services/gemini';
import { saveSession } from '../services/supabase';
import * as live from '../services/live';
import type { ExecutionResult } from '../types';

const USE_LIVE = import.meta.env.VITE_USE_GEMINI_LIVE === 'true';
const USE_LIVE_FALLBACK = import.meta.env.VITE_USE_GEMINI_LIVE_FALLBACK === 'true';

const MONACO_LANGUAGE: Record<string, string> = {
  python: 'python',
  javascript: 'javascript',
  java: 'java',
  cpp: 'cpp',
};

// ── Legacy helpers ──────────────────────────────────────────────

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

// ── Voice status dot ────────────────────────────────────────────

function getVoiceDotClass(voiceStatus: string): string {
  if (voiceStatus.includes('Listening')) return 'voice-dot-listening';
  if (voiceStatus.includes('Recording')) return 'voice-dot-recording';
  if (voiceStatus.includes('Transcribing') || voiceStatus.includes('thinking')) return 'voice-dot-processing';
  if (voiceStatus.includes('speaking') || voiceStatus.includes('Connected')) return 'voice-dot-speaking';
  if (voiceStatus.includes('Connecting')) return 'voice-dot-processing';
  if (voiceStatus.includes('Error') || voiceStatus.includes('unavailable')) return 'voice-dot-idle';
  return 'voice-dot-idle';
}

// ── Float32 PCM → base64 PCM16 LE for Live API ─────────────────

function float32ToPcm16Base64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

// ── Component ───────────────────────────────────────────────────

export default function InterviewScreen() {
  const { state, dispatch } = useInterview();
  const { user } = useAuth();
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState('');
  const [results, setResults] = useState<ExecutionResult[]>([]);
  const [voiceStatus, setVoiceStatus] = useState<string>('Initializing...');
  const [vadEnabled, setVadEnabled] = useState(false);
  const [useLiveMode, setUseLiveMode] = useState(USE_LIVE);
  const [liveFallbackBanner, setLiveFallbackBanner] = useState('');
  const introPlayedRef = useRef(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const startTimeRef = useRef(Date.now());
  const turnTokenRef = useRef(0);
  // Mic stream ref for Live mode
  const micStreamRef = useRef<MediaStream | null>(null);
  const micProcessorRef = useRef<ScriptProcessorNode | null>(null);
  const micContextRef = useRef<AudioContext | null>(null);

  const navigate = useNavigate();
  const [submitPhase, setSubmitPhase] = useState<'idle' | 'executing' | 'scoring' | 'error'>('idle');
  const [submitError, setSubmitError] = useState('');
  const [pendingResults, setPendingResults] = useState<ExecutionResult[] | null>(null);

  const problem = state.problem!;

  // Accumulate transcription text across partials.
  // The Live API sends cumulative text per event (each partial replaces the previous).
  // We store the latest partial and finalize when finished=true.
  const inputAccRef = useRef('');
  const outputAccRef = useRef('');

  // ── Live mode: start mic streaming ────────────────────────────

  const startMicStream = useCallback(() => {
    navigator.mediaDevices.getUserMedia({ audio: { sampleRate: 16000, channelCount: 1, echoCancellation: true } })
      .then(stream => {
        micStreamRef.current = stream;
        const ctx = new AudioContext({ sampleRate: 16000 });
        micContextRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const processor = ctx.createScriptProcessor(4096, 1, 1);
        micProcessorRef.current = processor;
        source.connect(processor);
        processor.connect(ctx.destination);
        processor.onaudioprocess = (e) => {
          const float32 = e.inputBuffer.getChannelData(0);
          const base64 = float32ToPcm16Base64(float32);
          live.sendAudioChunk(base64);
        };
      })
      .catch(() => {
        dispatch({ type: 'SET_VOICE_ERROR', error: 'Microphone access denied' });
        setVoiceStatus('Mic denied');
      });
  }, [dispatch]);

  const stopMicStream = useCallback(() => {
    micProcessorRef.current?.disconnect();
    micProcessorRef.current = null;
    micContextRef.current?.close().catch(() => {});
    micContextRef.current = null;
    micStreamRef.current?.getTracks().forEach(t => t.stop());
    micStreamRef.current = null;
  }, []);

  // ── Live mode: connect ────────────────────────────────────────

  const connectLive = useCallback(async () => {
    dispatch({ type: 'SET_LIVE_CONNECTION_STATE', state: 'connecting' });
    setVoiceStatus('Connecting...');

    try {
      await live.connect(
        problem.title,
        problem.description,
        stateRef.current.language,
        stateRef.current.interviewerStyle,
        {
          onConnectionStateChange(s) {
            dispatch({ type: 'SET_LIVE_CONNECTION_STATE', state: s });
            if (s === 'connected') {
              setVoiceStatus('Connected — listening');
            } else if (s === 'disconnected') {
              stopMicStream();
              setVoiceStatus('Disconnected');
            } else if (s === 'error') {
              stopMicStream();
              setVoiceStatus('Connection error');
            }
          },
          onInputTranscription(text, isFinal) {
            // Each event's text is cumulative (replaces previous partial).
            // finished=true means the transcription for this turn is done.
            inputAccRef.current = text;
            if (isFinal) {
              const finalText = inputAccRef.current.trim();
              inputAccRef.current = '';
              if (finalText) {
                dispatch({ type: 'FINALIZE_USER_TURN', text: finalText });
              } else {
                dispatch({ type: 'SET_INPUT_TRANSCRIPT_DRAFT', text: '' });
              }
            } else {
              dispatch({ type: 'SET_INPUT_TRANSCRIPT_DRAFT', text });
            }
          },
          onOutputTranscription(text, isFinal) {
            // Same cumulative semantics as input transcription.
            outputAccRef.current = text;
            if (isFinal) {
              const finalText = outputAccRef.current.trim();
              outputAccRef.current = '';
              if (finalText) {
                dispatch({ type: 'FINALIZE_INTERVIEWER_TURN', text: finalText });
              } else {
                dispatch({ type: 'SET_OUTPUT_TRANSCRIPT_DRAFT', text: '' });
              }
              dispatch({ type: 'SET_MODEL_SPEAKING', value: false });
            } else {
              dispatch({ type: 'SET_OUTPUT_TRANSCRIPT_DRAFT', text });
              dispatch({ type: 'SET_MODEL_SPEAKING', value: true });
            }
          },
          onAudio() {
            dispatch({ type: 'SET_MODEL_SPEAKING', value: true });
          },
          onInterrupted() {
            dispatch({ type: 'SET_MODEL_SPEAKING', value: false });
            dispatch({ type: 'CLEAR_TRANSCRIPT_DRAFTS' });
            inputAccRef.current = '';
            outputAccRef.current = '';
          },
          onError(error) {
            dispatch({ type: 'SET_VOICE_ERROR', error });
            setVoiceStatus('Error: ' + error);
          },
        },
      );

      // Send intro prompt as first text turn
      live.sendText(
        'Start the interview now. Briefly introduce the problem, read the high-level prompt aloud, and ask the candidate for their approach.',
      );

      // Start streaming mic
      startMicStream();
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Failed to connect';
      dispatch({ type: 'SET_LIVE_CONNECTION_STATE', state: 'error' });
      dispatch({ type: 'SET_VOICE_ERROR', error: msg });

      // Fallback to legacy if enabled
      if (USE_LIVE_FALLBACK) {
        introPlayedRef.current = false; // allow legacy init effect to run
        setUseLiveMode(false);
        setLiveFallbackBanner('Realtime voice unavailable, switching to standard voice mode.');
        setVoiceStatus('Initializing...');
      } else {
        setVoiceStatus('Connection failed');
      }
    }
  }, [problem, dispatch, startMicStream, stopMicStream]);

  // ── Live mode: init ───────────────────────────────────────────

  useEffect(() => {
    if (!useLiveMode) return;
    if (introPlayedRef.current) return;
    introPlayedRef.current = true;

    connectLive();

    return () => {
      stopMicStream();
      live.disconnect();
    };
  }, [useLiveMode, connectLive, stopMicStream]);

  // ── Legacy mode: init ─────────────────────────────────────────

  useEffect(() => {
    if (useLiveMode) return;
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
  }, [useLiveMode, problem, state.interviewerStyle, dispatch]);

  // ── Legacy: VAD handlers ──────────────────────────────────────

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

  // ── Run / Submit (unchanged) ──────────────────────────────────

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
      // Disconnect live session before navigating
      if (useLiveMode) {
        stopMicStream();
        live.disconnect();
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

  // ── Live mode: retry connect ──────────────────────────────────

  const handleRetryLive = () => {
    introPlayedRef.current = false;
    dispatch({ type: 'SET_VOICE_ERROR', error: null });
    dispatch({ type: 'SET_LIVE_CONNECTION_STATE', state: 'disconnected' });
    connectLive();
    introPlayedRef.current = true;
  };

  const diffClass = problem.difficulty === 'easy' ? 'badge-easy' : problem.difficulty === 'medium' ? 'badge-medium' : 'badge-hard';

  // Live error UI (blocking, no fallback)
  const showLiveError = useLiveMode && state.liveConnectionState === 'error' && state.voiceError && !USE_LIVE_FALLBACK;

  return (
    <div className="screen" style={{ background: 'var(--bg-root)' }}>
      {/* Legacy VAD — only in legacy mode */}
      {!useLiveMode && vadEnabled && (
        <VadListener
          key={vadEnabled ? 'on' : 'off'}
          onSpeechStart={handleSpeechStart}
          onSpeechEnd={handleSpeechEnd}
        />
      )}

      {/* Fallback banner */}
      {liveFallbackBanner && (
        <div style={{
          padding: '0.5rem 1rem',
          background: 'var(--warning-bg, #fef3cd)',
          color: 'var(--warning-text, #856404)',
          fontSize: '0.85rem',
          textAlign: 'center',
          borderBottom: '1px solid var(--border)',
        }}>
          {liveFallbackBanner}
        </div>
      )}

      {/* Live error overlay */}
      {showLiveError && (
        <div style={{
          position: 'absolute',
          inset: 0,
          zIndex: 100,
          background: 'rgba(0,0,0,0.6)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}>
          <div style={{
            background: 'var(--bg-surface)',
            padding: '2rem',
            borderRadius: '12px',
            textAlign: 'center',
            maxWidth: '400px',
          }}>
            <p style={{ marginBottom: '1rem', color: 'var(--error)' }}>{state.voiceError}</p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
              <button className="btn-primary" onClick={handleRetryLive}>Retry</button>
              <button className="btn-secondary" onClick={() => navigate('/setup')}>Back to Setup</button>
            </div>
          </div>
        </div>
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

          {/* Finalized transcript */}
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

          {/* Live transcript drafts */}
          {useLiveMode && (state.outputTranscriptDraft || state.inputTranscriptDraft) && (
            <div style={{ opacity: 0.6, fontStyle: 'italic', fontSize: '0.83rem', marginTop: '0.5rem' }}>
              {state.outputTranscriptDraft && (
                <div style={{ marginBottom: '0.3rem' }}>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--accent)', textTransform: 'uppercase' }}>Interviewer</span>
                  <p style={{ marginTop: '0.1rem' }}>{state.outputTranscriptDraft}</p>
                </div>
              )}
              {state.inputTranscriptDraft && (
                <div>
                  <span style={{ fontFamily: 'var(--font-mono)', fontSize: '0.7rem', color: 'var(--text-secondary)', textTransform: 'uppercase' }}>You</span>
                  <p style={{ marginTop: '0.1rem' }}>{state.inputTranscriptDraft}</p>
                </div>
              )}
            </div>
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
            <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)' }}>Loading editor…</div>}>
              <Editor
                height="100%"
                language={MONACO_LANGUAGE[state.language]}
                value={state.code}
                onChange={val => dispatch({ type: 'SET_CODE', code: val ?? '' })}
                theme="vs-dark"
                options={{ minimap: { enabled: false }, fontSize: 14, fontFamily: 'JetBrains Mono, monospace', padding: { top: 12 } }}
              />
            </Suspense>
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
