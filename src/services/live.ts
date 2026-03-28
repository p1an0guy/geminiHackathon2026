import { GoogleGenAI, Modality, type LiveServerMessage } from '@google/genai';
import type { LiveConnectionState, InterviewerStyle } from '../types';

interface LiveTokenResponse {
  token: string;
  model: string;
  expiresAt: string;
  newSessionExpiresAt: string;
}

export interface LiveCallbacks {
  onConnectionStateChange: (state: LiveConnectionState) => void;
  onInputTranscription: (text: string, isFinal: boolean) => void;
  onOutputTranscription: (text: string, isFinal: boolean) => void;
  onAudio: (data: ArrayBuffer) => void;
  onInterrupted: () => void;
  onError: (error: string) => void;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
let session: any = null;
let audioContext: AudioContext | null = null;
let nextPlayTime = 0;

async function fetchToken(
  problemTitle: string,
  problemDescription: string,
  language: string,
  interviewerStyle: InterviewerStyle,
): Promise<LiveTokenResponse> {
  const res = await fetch('/api/live-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ problemTitle, problemDescription, language, interviewerStyle }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({ error: 'Unknown error' }));
    throw new Error(body.error || `Token request failed: ${res.status}`);
  }
  return res.json();
}

export async function connect(
  problemTitle: string,
  problemDescription: string,
  language: string,
  interviewerStyle: InterviewerStyle,
  callbacks: LiveCallbacks,
): Promise<void> {
  callbacks.onConnectionStateChange('connecting');

  const tokenData = await fetchToken(problemTitle, problemDescription, language, interviewerStyle);

  const ai = new GoogleGenAI({ apiKey: tokenData.token });

  audioContext = new AudioContext({ sampleRate: 24000 });
  nextPlayTime = 0;

  session = await ai.live.connect({
    model: tokenData.model,
    config: {
      responseModalities: [Modality.AUDIO],
    },
    callbacks: {
      onopen() {
        callbacks.onConnectionStateChange('connected');
      },
      onmessage(message: LiveServerMessage) {
        const sc = message.serverContent;

        // Audio data — extract from modelTurn parts
        if (sc?.modelTurn?.parts) {
          for (const part of sc.modelTurn.parts) {
            if (part.inlineData?.data) {
              const raw = atob(part.inlineData.data);
              const bytes = new Uint8Array(raw.length);
              for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
              playAudioChunk(bytes.buffer, callbacks);
            }
          }
        }

        // Input transcription (user speech)
        // Transcription events are independent of turnComplete.
        // Use transcription.finished as the finality signal.
        if (sc?.inputTranscription?.text != null) {
          const isFinal = !!sc.inputTranscription.finished;
          callbacks.onInputTranscription(sc.inputTranscription.text, isFinal);
        }

        // Output transcription (model speech)
        if (sc?.outputTranscription?.text != null) {
          const isFinal = !!sc.outputTranscription.finished;
          callbacks.onOutputTranscription(sc.outputTranscription.text, isFinal);
        }

        // Interruption
        if (sc?.interrupted) {
          stopAudioPlayback();
          callbacks.onInterrupted();
        }
      },
      onerror(e: { message?: string }) {
        teardown();
        callbacks.onConnectionStateChange('error');
        callbacks.onError(e.message ?? 'Live session error');
      },
      onclose() {
        teardown();
        callbacks.onConnectionStateChange('disconnected');
      },
    },
  });
}

export function sendAudioChunk(pcm16Base64: string): void {
  if (!session) return;
  session.sendRealtimeInput({
    audio: {
      data: pcm16Base64,
      mimeType: 'audio/pcm;rate=16000',
    },
  });
}

export function sendText(text: string): void {
  if (!session) return;
  session.sendClientContent({
    turns: [{ role: 'user', parts: [{ text }] }],
    turnComplete: true,
  });
}

export function disconnect(): void {
  if (session) {
    try {
      session.close();
    } catch {
      // ignore close errors
    }
  }
  teardown();
}

/** Clean up module state without trying to close the session (used by onerror/onclose). */
function teardown(): void {
  session = null;
  if (audioContext) {
    audioContext.close().catch(() => {});
    audioContext = null;
  }
  nextPlayTime = 0;
}

function playAudioChunk(pcmBuffer: ArrayBuffer, callbacks: LiveCallbacks): void {
  if (!audioContext) return;

  callbacks.onAudio(pcmBuffer);

  // Convert PCM16 LE to Float32
  const int16 = new Int16Array(pcmBuffer);
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }

  const buffer = audioContext.createBuffer(1, float32.length, 24000);
  buffer.getChannelData(0).set(float32);

  const source = audioContext.createBufferSource();
  source.buffer = buffer;
  source.connect(audioContext.destination);

  const now = audioContext.currentTime;
  const startTime = Math.max(now, nextPlayTime);
  source.start(startTime);
  nextPlayTime = startTime + buffer.duration;
}

function stopAudioPlayback(): void {
  nextPlayTime = 0;
  if (audioContext) {
    const sr = audioContext.sampleRate;
    audioContext.close().catch(() => {});
    audioContext = new AudioContext({ sampleRate: sr });
  }
}

export function isConnected(): boolean {
  return session != null;
}
