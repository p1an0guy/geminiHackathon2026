# Architecture Decisions

## Server / Client Boundary
- All AI API keys (Gemini, Groq, Judge0) are server-side only — never in the browser
- `src/` is entirely Vite-bundled and public; no secrets or hidden test data goes here
- `data/hidden-tests.json` lives outside `src/` so Vite never touches it
- Client sends `{ code, language, problemId, mode }` to `/api/execute` — never test cases

## Execution Model
- Function-only harness model (like LeetCode): user writes the function body only
- `/api/execute` generates the harness server-side, injects user code, runs via Judge0
- MVP constraint: all problems use primitive inputs only (arrays, strings, numbers)
- Linked list / tree input builders deferred to v2

## Voice Pipeline
- VAD (client) → `/api/stt` Groq Whisper → `/api/interviewer` Gemini → `/api/tts` Gemini TTS
- Queue model: VAD is disabled while TTS is playing (no barge-in in MVP)
- Echo cancellation enabled via `getUserMedia({ audio: { echoCancellation: true } })`

## Session Recovery
- Active interview state lives in React Context only (no persistence)
- On refresh, context is lost; ProtectedRoute redirects to `/setup`
- No sessionStorage/localStorage persistence in MVP

## Submit Failure Handling
- Judge0 fails → user stays in interview, toast error, can retry submit
- Gemini feedback fails → feedback_error state, retry feedback button (no re-execution)
- Supabase write fails → non-blocking, toast warning, feedback screen still shown

## Problem Bank
- `src/data/problems.json` — visible data (description, starter code, visible test cases)
- `data/hidden-tests.json` — hidden test cases, server-only
- Sessions store `problem_id` only (no content snapshot); replay risk if bank changes (v2 concern)

## Routing / Auth
- All routes except `/` require Supabase auth
- `/pre-interview`, `/interview`, `/feedback` also require `problem` in context
- `/feedback` requires `feedback` in context
- Missing context → redirect to `/setup`
