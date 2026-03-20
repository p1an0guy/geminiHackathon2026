# API Contracts

All AI/secret calls go through Vercel serverless functions in `/api/`. Client never holds API keys.

---

## POST /api/stt
Transcribes audio using Groq `whisper-large-v3-turbo`.
```
Request:  multipart/form-data { audio: Blob (webm/wav) }
Response: { transcript: string }
Errors:   400 missing audio | 502 Groq error
```

## POST /api/interviewer
Generates interviewer's next response (Gemini 2.0 Flash).
```
Request: {
  problemTitle: string,
  problemDescription: string,
  language: SupportedLanguage,
  interviewerStyle: 'neutral' | 'big_tech' | 'supportive',
  turns: InterviewerTurn[],
  currentCode: string
}
Response: { reply: string }
Errors:   400 missing fields | 502 Gemini error
```

## POST /api/tts
Text-to-speech via Gemini 2.5 Flash TTS. Returns audio stream.
```
Request:  { text: string, style: 'neutral' | 'big_tech' | 'supportive' }
Response: audio/mpeg stream
Errors:   400 missing text | 502 Gemini error
```

## POST /api/feedback
Scores the completed interview (Gemini strict JSON schema output).
```
Request: {
  problemTitle: string,
  problemDescription: string,
  language: SupportedLanguage,
  finalCode: string,
  transcript: InterviewerTurn[],
  executionResults: ExecutionResult[]
}
Response: TechnicalFeedback
Errors:   400 missing fields | 502 Gemini error | 502 invalid JSON
```

## POST /api/chat
Post-interview coaching chat, relevance-gated (Gemini).
```
Request: {
  messages: { role: 'user' | 'assistant', content: string }[],
  context: {
    problemTitle: string,
    finalCode: string,
    feedback: TechnicalFeedback,
    transcript: InterviewerTurn[]
  }
}
Response: { reply: string, blocked?: boolean }
Errors:   400 no messages | 502 Gemini error
```

## POST /api/execute
Proxies to Judge0. Client never sends test cases.
```
Request:  { code: string, language: SupportedLanguage, problemId: string, mode: 'run' | 'submit' }
Response: { results: ExecutionResult[] }
Errors:   400 missing fields | 404 unknown problemId | 429 Judge0 rate limit | 502 Judge0 error

- 'run'    → visible test cases only (loaded server-side from src/data/problems.json)
- 'submit' → visible + hidden test cases (hidden loaded from data/hidden-tests.json)
```

---

## Judge0 Language IDs
| Language | ID |
|---|---|
| Python | 71 |
| JavaScript | 63 |
| Java | 62 |
| C++ | 54 |
