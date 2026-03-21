# Architecture Decisions

## Server / Client Boundary
- All AI API keys (Gemini, Judge0) are server-side only — never in the browser
- `src/` is entirely Vite-bundled and public; no secrets or hidden test data goes here
- `data/hidden-tests.json` lives outside `src/` so Vite never touches it
- Client sends `{ code, language, problemId, mode }` to `/api/execute` — never test cases

## Execution Model
- Function-only harness model (like LeetCode): user writes the function body only
- `/api/execute` generates the harness server-side, injects user code, runs via Judge0
- MVP constraint: all problems use primitive inputs only (arrays, strings, numbers)
- Java 2D-array results use `canonicalize2D` for order-independent comparison
- C++ harness is a stub (always PASS); full implementation deferred to v2
- Linked list / tree input builders deferred to v2

## Voice Pipeline
- VAD (client) → `/api/stt` Gemini 2.0 Flash → `/api/interviewer` Gemini 2.0 Flash → `/api/tts` Gemini 2.5 Flash TTS
- VAD lives in a keyed `VadListener` child component; flipping `vadEnabled` remounts the hook (true disarm)
- Turn token (`turnTokenRef`) incremented on each new TTS turn; async callbacks discard themselves if token changed
- `isRecording` set truthfully from `onSpeechStart` / `onSpeechEnd` (only when turn is eligible)
- Echo cancellation enabled via `getUserMedia({ audio: { echoCancellation: true } })`
- STT provider is Gemini; swap to Groq is isolated to `api/stt.js`

## Chat Relevance Gating
- Heuristic prefilter on latest user message: regex match against in-scope terms (algorithm, complexity, code, feedback categories, etc.) and out-of-scope terms (weather, food, sports, etc.)
- Obvious out-of-scope → immediate block, no Gemini call
- Clear in-scope or ambiguous → Gemini call with relevance instruction as backstop

## Session Recovery
- Active interview state lives in React Context only (no persistence)
- On refresh, context is lost; ProtectedRoute redirects to `/setup`
- No sessionStorage/localStorage persistence in MVP

## Submit Failure Handling
- Judge0 fails → user stays in interview, error message, can retry submit
- Gemini feedback fails → error state, retry feedback button (no re-execution); `pendingResults` cleared on each new submit attempt
- Supabase write fails → awaited before navigate; failure passed via React Router `location.state` to FeedbackScreen as a banner

## Auth
- Google OAuth uses `redirectTo: window.location.origin + '/setup'` — works correctly across localhost, staging, and production

## Problem Bank
- `src/data/problems.json` — visible data (description, starter code, visible test cases)
- `data/hidden-tests.json` — hidden test cases, server-only
- Sessions store `problem_id` only (no content snapshot); replay risk if bank changes (v2 concern)

## Schema Bootstrap
- `supabase/migrations/20260320000000_create_sessions.sql` — sessions table + RLS policies
- Apply via Supabase dashboard SQL editor or `supabase db push`

## Routing / Auth
- All routes except `/` require Supabase auth
- `/pre-interview`, `/interview` require `problem` in context
- `/feedback` requires `feedback` in context
- Missing context → redirect to `/setup`
