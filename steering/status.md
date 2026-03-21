# Current Status

## Completed ✅
- All 8 MVP tasks implemented and committed
- Post-MVP fixes applied (see PROGRESS.md)
- Code review hardening pass complete (8 fixes)
- Production-grade UI design overhaul complete

## Task Queue — all done
1. ✅ Task 1 — Project scaffold + routing
2. ✅ Task 2 — Supabase auth
3. ✅ Task 3 — Problem bank + setup screen
4. ✅ Task 4 — Monaco editor + Judge0 execution
5. ✅ Task 5 — Voice pipeline (VAD → Gemini STT → Gemini interviewer → Gemini TTS)
6. ✅ Task 6 — Submit + feedback API
7. ✅ Task 7 — Feedback screen + coaching chat
8. ✅ Task 8 — Session persistence

## Hardening Pass
- Java/C++ removed from language selector (deferred to V2)
- `dangerouslySetInnerHTML` replaced with safe rendering
- Chat blocked detection uses substring match (not exact equality)
- Judge0 poll response validated before access
- Problem data cached at module level in execute.js
- Session save is fire-and-forget (non-blocking navigation)
- Chat auto-scrolls to latest message
- Full UI design system: dark theme, JetBrains Mono + DM Sans, animations

## Key Decisions Log
| Decision | Choice | Reason |
|---|---|---|
| AI provider | Gemini for everything (STT, interviewer, TTS, feedback, chat) | Single API key, consistent quality |
| Code editor | Monaco (`@monaco-editor/react`) | Same as VS Code, drop-in React component |
| Code execution | Judge0 RapidAPI free tier | Simple REST, no self-hosting needed for MVP |
| Execution model | Function-only harness | Matches LeetCode UX |
| Voice turn model | Keyed VadListener + turn token | True disarm via remount; stale callbacks rejected by token |
| Session recovery | Redirect to `/setup` on refresh | Simplest for MVP |
| Problem bank | 10-problem seed (primitives only) | Trees/linked lists need complex harness builders |
| Languages | Python + JavaScript only (MVP) | Java/C++ harnesses incomplete, deferred to V2 |
| Auth | Supabase email + Google OAuth | Google OAuth uses `redirectTo: window.location.origin + '/setup'` |
| Hosting | Vercel | Zero-config serverless functions |
| Chat relevance gating | Heuristic prefilter + Gemini fallback | Deterministic block for obvious off-topic; model handles ambiguous |
| Schema bootstrap | `supabase/migrations/` SQL file | Self-contained setup, no manual PLAN.md reading required |
| UI approach | Global CSS + inline styles (no framework) | Lightweight, no extra deps, all CSS vars for consistency |
