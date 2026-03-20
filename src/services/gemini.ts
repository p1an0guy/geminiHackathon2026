import type { InterviewerTurn, InterviewerStyle, SupportedLanguage, TechnicalFeedback, ExecutionResult } from '../types';

export async function transcribeAudio(audioBlob: Blob): Promise<string> {
  const form = new FormData();
  form.append('audio', audioBlob);
  const res = await fetch('/api/stt', { method: 'POST', body: form });
  if (!res.ok) throw new Error('Transcription failed');
  const data = await res.json();
  return data.transcript as string;
}

export async function getInterviewerReply(
  problemTitle: string,
  problemDescription: string,
  language: SupportedLanguage,
  interviewerStyle: InterviewerStyle,
  turns: InterviewerTurn[],
  currentCode: string
): Promise<string> {
  const res = await fetch('/api/interviewer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ problemTitle, problemDescription, language, interviewerStyle, turns, currentCode }),
  });
  if (!res.ok) throw new Error('Interviewer failed');
  const data = await res.json();
  return data.reply as string;
}

export async function playTTS(text: string, style: InterviewerStyle): Promise<void> {
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, style }),
  });
  if (!res.ok) throw new Error('TTS failed');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const audio = new Audio(url);
    audio.onended = () => { URL.revokeObjectURL(url); resolve(); };
    audio.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Audio playback failed')); };
    audio.play().catch(reject);
  });
}

export async function getFeedback(
  problemTitle: string,
  problemDescription: string,
  language: SupportedLanguage,
  finalCode: string,
  transcript: InterviewerTurn[],
  executionResults: ExecutionResult[]
): Promise<TechnicalFeedback> {
  const res = await fetch('/api/feedback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ problemTitle, problemDescription, language, finalCode, transcript, executionResults }),
  });
  if (!res.ok) throw new Error('Feedback failed');
  return res.json() as Promise<TechnicalFeedback>;
}

export async function getChatReply(
  messages: { role: 'user' | 'assistant'; content: string }[],
  context: {
    problemTitle: string;
    finalCode: string;
    feedback: TechnicalFeedback;
    transcript: InterviewerTurn[];
  }
): Promise<{ reply: string; blocked?: boolean }> {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ messages, context }),
  });
  if (!res.ok) throw new Error('Chat failed');
  return res.json() as Promise<{ reply: string; blocked?: boolean }>;
}
