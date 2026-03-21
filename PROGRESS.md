# Glitch — Progress

## Status: All MVP tasks complete ✅

---

## Phase 0.5: Git init + CI — ✅ Complete
- Commit: `ccd3876 chore: init repo + CI workflow`
- Files: `.gitignore`, `.github/workflows/ci.yml`

## Task 1: Project scaffold + routing — ✅ Complete
- Commit: `769ec5a feat: Task 1 — project scaffold, routing, types, context`
- Files created:
  - `package.json`, `vite.config.ts`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`
  - `eslint.config.js`, `index.html`, `.env.example`
  - `src/types/index.ts` — all shared types
  - `src/context/InterviewContext.tsx` — useReducer-based global state
  - `src/screens/HomeScreen.tsx`, `SetupScreen.tsx`, `PreInterviewScreen.tsx`, `InterviewScreen.tsx`, `FeedbackScreen.tsx` — stubs
  - `src/components/ProtectedRoute.tsx` — route guard (requireAuth no-op until Task 2)
  - `src/App.tsx` — BrowserRouter + all routes wired
  - `src/main.tsx`, `src/vite-env.d.ts`
- Notes: `npm install --legacy-peer-deps` required due to `@ricky0123/vad-react` peer dep on React 18 vs React 19

## Task 2: Supabase auth — ✅ Complete
- Commit: `b75b529 feat: Task 2 — Supabase auth, AuthContext, ProtectedRoute wired`
- Files created/modified:
  - `src/services/supabase.ts` — Supabase client
  - `src/context/AuthContext.tsx` — AuthProvider with user, loading, signIn/signUp/signOut
  - `src/screens/HomeScreen.tsx` — login/signup form, Google OAuth, redirect on auth
  - `src/components/ProtectedRoute.tsx` — wired to real Supabase session
  - `src/App.tsx` — wrapped with AuthProvider
  - `src/screens/SetupScreen.tsx` — logout button added

## Task 3: Problem bank + setup screen — ✅ Complete
- Commits: `11c2c4d feat: Task 3a`, `c68b045 feat: Task 3b`
- Files created/modified:
  - `src/data/problems.json` — 10-problem seed (arrays, strings, numbers; all 4 languages; visible test cases + harnessConfig)
  - `data/hidden-tests.json` — server-only hidden test cases (4 per problem)
  - `src/services/problemLoader.ts` — getProblems, getRandomProblem, getProblemById
  - `src/screens/SetupScreen.tsx` — difficulty/topic/language/style dropdowns, random problem selection, dispatches to context
  - `tsconfig.app.json` — added `resolveJsonModule: true`

## Task 4: Monaco editor + Judge0 execution — ✅ Complete
- Commit: `7133ccd feat: Task 4 — Monaco editor, Judge0 execution, PreInterviewScreen`
- Files created/modified:
  - `api/execute.js` — harness generation (Python/JS/Java/C++), Judge0 batch submit + poll, hidden test lookup
  - `src/services/judge0.ts` — client fetch wrapper for /api/execute
  - `src/screens/InterviewScreen.tsx` — split-pane: problem left, Monaco editor + Run button + results panel right
  - `src/screens/PreInterviewScreen.tsx` — mic permission check, problem preview, Start/Back buttons
- Notes: Java/C++ harnesses are functional stubs for MVP; Python and JavaScript are fully correct

## Task 5: Voice pipeline — ✅ Complete
- Commits: `cbd90bc feat: Task 5a`, `ca4cd54 feat: Task 5b`
- Files created/modified:
  - `api/stt.js` — Gemini 2.0 Flash audio transcription (multipart/form-data → transcript)
  - `api/interviewer.js` — Gemini 2.0 Flash interviewer reasoning (style-aware system prompt)
  - `api/tts.js` — Gemini 2.5 Flash TTS (returns audio/mpeg buffer)
  - `src/services/gemini.ts` — client wrappers: transcribeAudio, getInterviewerReply, playTTS, getFeedback, getChatReply
  - `src/screens/InterviewScreen.tsx` — TTS intro on mount, useMicVAD integration, VAD disabled during TTS, voice bar UI, transcript display, stateRef pattern for stale closure safety
- Notes: STT uses Gemini (not Groq) as decided; swap to Groq is isolated to api/stt.js

## Task 6: Submit + feedback — ✅ Complete
- Commit: `83c7873 feat: Task 6 — Submit button, api/feedback, submit flow`
- Files created/modified:
  - `api/feedback.js` — Gemini 2.0 Flash structured JSON feedback (strict schema, all 16 TechnicalFeedback fields)
  - `src/screens/InterviewScreen.tsx` — Submit button, executing/scoring/error states, retry feedback button (no re-execution), navigates to /feedback on success

## Task 7: Feedback screen + coaching chat — ✅ Complete
- Commit: `994a416 feat: Task 7 — FeedbackScreen, score cards, coaching chat, api/chat`
- Files created/modified:
  - `api/chat.js` — Gemini 2.0 Flash coaching chat with relevance gating (off-topic → polite refusal)
  - `src/screens/FeedbackScreen.tsx` — overall score, 6-category score cards with color-coded bars, summary, big-O analysis, best/worst quotes, coaching chat UI

## Task 8: Session persistence — ✅ Complete
- Commit: `5b72ed3 feat: Task 8 — session persistence to Supabase (non-blocking)`
- Files modified:
  - `src/services/supabase.ts` — added saveSession(Omit<SessionRecord, 'id' | 'created_at'>)
  - `src/screens/InterviewScreen.tsx` — saveSession called after feedback dispatch, non-blocking (.catch → toast), startTimeRef tracks duration

---

## To run

1. Copy `.env.example` → `.env.local` and fill in:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `GEMINI_API_KEY`
   - `JUDGE0_RAPIDAPI_KEY`
2. Run the Supabase SQL from `PLAN.md` (sessions table + RLS policies)
3. `npm run dev` for local dev
4. Deploy to Vercel — `api/` functions are auto-detected

## Open items
- Java/C++ harnesses are simplified stubs; per-test-case assertions not fully correct (deferred to v2)
- No git remote configured yet (add with `git remote add origin <url>`)
