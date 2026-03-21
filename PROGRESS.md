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
  - `src/screens/` — 5 stub screens
  - `src/components/ProtectedRoute.tsx` — route guard
  - `src/App.tsx`, `src/main.tsx`, `src/vite-env.d.ts`
- Notes: `npm install --legacy-peer-deps` required (`@ricky0123/vad-react` peer dep on React 18 vs 19)

## Task 2: Supabase auth — ✅ Complete
- Commit: `b75b529 feat: Task 2 — Supabase auth, AuthContext, ProtectedRoute wired`
- Files created/modified:
  - `src/services/supabase.ts` — Supabase client
  - `src/context/AuthContext.tsx` — AuthProvider with user, loading, signIn/signUp/signOut; Google OAuth uses `redirectTo: window.location.origin + '/setup'`
  - `src/screens/HomeScreen.tsx` — login/signup form, Google OAuth, redirect on auth
  - `src/components/ProtectedRoute.tsx` — wired to real Supabase session
  - `src/App.tsx` — wrapped with AuthProvider
  - `src/screens/SetupScreen.tsx` — logout button added

## Task 3: Problem bank + setup screen — ✅ Complete
- Commits: `11c2c4d feat: Task 3a`, `c68b045 feat: Task 3b`
- Files created/modified:
  - `src/data/problems.json` — 10-problem seed (all 4 languages, visible test cases, harnessConfig)
  - `data/hidden-tests.json` — server-only hidden test cases (4 per problem)
  - `src/services/problemLoader.ts` — getProblems, getRandomProblem, getProblemById
  - `src/screens/SetupScreen.tsx` — difficulty/topic/language/style dropdowns, random problem selection
  - `tsconfig.app.json` — added `resolveJsonModule: true`

## Task 4: Monaco editor + Judge0 execution — ✅ Complete
- Commit: `7133ccd feat: Task 4 — Monaco editor, Judge0 execution, PreInterviewScreen`
- Files created/modified:
  - `api/execute.js` — harness generation (Python/JS/Java/C++), Judge0 batch submit + poll, hidden test lookup
  - `src/services/judge0.ts` — client fetch wrapper for /api/execute
  - `src/screens/InterviewScreen.tsx` — split-pane: problem left, Monaco editor + Run button + results panel right
  - `src/screens/PreInterviewScreen.tsx` — mic permission check, problem preview, Start/Back buttons
- Notes: Java 2D-array comparison uses `canonicalize2D` helper (fixed post-task); C++ harness is a stub

## Task 5: Voice pipeline — ✅ Complete
- Commits: `cbd90bc feat: Task 5a`, `ca4cd54 feat: Task 5b`
- Files created/modified:
  - `api/stt.js` — Gemini 2.0 Flash audio transcription (multipart/form-data → transcript)
  - `api/interviewer.js` — Gemini 2.0 Flash interviewer reasoning (style-aware system prompt)
  - `api/tts.js` — Gemini 2.5 Flash TTS (returns audio/mpeg buffer)
  - `src/services/gemini.ts` — client wrappers: transcribeAudio, getInterviewerReply, playTTS, getFeedback, getChatReply
  - `src/screens/InterviewScreen.tsx` — TTS intro on mount, VadListener keyed child, turn token for stale-callback rejection, truthful isRecording
- Notes: STT uses Gemini (not Groq); swap is isolated to `api/stt.js`

## Task 6: Submit + feedback — ✅ Complete
- Commit: `83c7873 feat: Task 6 — Submit button, api/feedback, submit flow`
- Files created/modified:
  - `api/feedback.js` — Gemini 2.0 Flash structured JSON feedback (strict schema, all 16 TechnicalFeedback fields)
  - `src/screens/InterviewScreen.tsx` — Submit button, executing/scoring/error states, retry feedback button (no re-execution)

## Task 7: Feedback screen + coaching chat — ✅ Complete
- Commit: `994a416 feat: Task 7 — FeedbackScreen, score cards, coaching chat, api/chat`
- Files created/modified:
  - `api/chat.js` — heuristic prefilter + Gemini fallback for relevance gating
  - `src/screens/FeedbackScreen.tsx` — overall score, 6-category score cards, summary, big-O, best/worst quotes, coaching chat UI; reads save-error from router state

## Task 8: Session persistence — ✅ Complete
- Commit: `5b72ed3 feat: Task 8 — session persistence to Supabase (non-blocking)`
- Files modified:
  - `src/services/supabase.ts` — added saveSession
  - `src/screens/InterviewScreen.tsx` — saveSession awaited before navigate; failure passed via router state to FeedbackScreen
  - `supabase/migrations/20260320000000_create_sessions.sql` — schema bootstrap (sessions table + RLS)

---

## Post-MVP fixes (all committed to main)

| Commit | Fix |
|---|---|
| `0713210` | Java harness: real 2D array comparison via `canonicalize2D`, not hardcoded `true` |
| `19df6b3` | Save-error banner moved to FeedbackScreen; `pendingResults` cleared on new submit; Supabase migration added |
| `852162e` | Google OAuth `redirectTo: window.location.origin + '/setup'` |
| `297e9cd` | Chat relevance gating: heuristic prefilter, Gemini fallback for ambiguous messages |
| `a31ebec` | VAD arm/disarm via keyed `VadListener`, turn token for stale-callback rejection, truthful `isRecording` |

## Code review hardening pass

| Commit | Fix |
|---|---|
| `da66f03` | Remove Java/C++ from language selector (deferred to V2) |
| `0325c2d` | Replace `dangerouslySetInnerHTML` with safe text rendering |
| `00ae705` | Chat off-topic detection: substring match instead of exact string equality |
| `380369d` | Validate Judge0 poll response structure (Array.isArray + optional chaining) |
| `09e94b2` | Cache problem data at module level in `api/execute.js` |
| `a29e3cf` | Session save is fire-and-forget (truly non-blocking navigation) |
| `f5fdd44` | Auto-scroll coaching chat in FeedbackScreen |
| `0fb3ab9` | Production-grade UI design overhaul (global CSS, dark theme, animations) |

---

## To run

1. Copy `.env.example` → `.env.local` and fill in:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `GEMINI_API_KEY`
   - `JUDGE0_RAPIDAPI_KEY`
2. Apply `supabase/migrations/20260320000000_create_sessions.sql` to your Supabase project
3. `npm run dev` for local dev
4. Deploy to Vercel — `api/` functions are auto-detected

## Open items
- Java and C++ harnesses deferred to V2 (languages hidden from UI)
- No git remote configured yet (`git remote add origin <url>`)
