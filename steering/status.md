# Current Status

## Completed ✅
- All 8 MVP tasks implemented and committed
- Post-MVP fixes applied (see PROGRESS.md)

## Task Queue — all done
1. ✅ Task 1 — Project scaffold + routing
2. ✅ Task 2 — Supabase auth
3. ✅ Task 3 — Problem bank + setup screen
4. ✅ Task 4 — Monaco editor + Judge0 execution
5. ✅ Task 5 — Voice pipeline (VAD → Gemini STT → Gemini interviewer → Gemini TTS)
6. ✅ Task 6 — Submit + feedback API
7. ✅ Task 7 — Feedback screen + coaching chat
8. ✅ Task 8 — Session persistence

## Key Decisions Log
| Decision | Choice | Reason |
|---|---|---|
| AI provider | Gemini for everything (STT, interviewer, TTS, feedback, chat) | Groq STT swappable via api/stt.js if latency is an issue |
| Code editor | Monaco (`@monaco-editor/react`) | Same as VS Code, drop-in React component |
| Code execution | Judge0 RapidAPI free tier | Simple REST, no self-hosting needed for MVP |
| Execution model | Function-only harness | Matches LeetCode UX |
| Voice turn model | Keyed VadListener + turn token | True disarm via remount; stale callbacks rejected by token |
| Session recovery | Redirect to `/setup` on refresh | Simplest for MVP |
| Problem bank | 10-problem seed (primitives only) | Trees/linked lists need complex harness builders |
| Auth | Supabase email + Google OAuth | Google OAuth uses `redirectTo: window.location.origin + '/setup'` |
| Hosting | Vercel | Zero-config serverless functions |
| Chat relevance gating | Heuristic prefilter + Gemini fallback | Deterministic block for obvious off-topic; model handles ambiguous |
| Schema bootstrap | `supabase/migrations/` SQL file | Self-contained setup, no manual PLAN.md reading required |
