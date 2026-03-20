# Current Status

## Completed
- [x] Project spec finalized (`PLAN.md`)
- [x] V2 backlog created (`V2.md`)
- [x] Steering files created (`steering/`)

## In Progress
- [ ] Task 1: Project scaffold + routing

## Task Queue
1. **Task 1** — Project scaffold + routing
   - Bootstrap Vite + React 19 + TypeScript
   - Install all deps (`@google/generative-ai`, `@monaco-editor/react`, `@supabase/supabase-js`, `@ricky0123/vad-react`, `react-router-dom`, `openai` for Groq)
   - Stub all 5 screens
   - Define all types in `src/types/index.ts`
   - Wire `InterviewContext` with useReducer
   - Set up React Router with `ProtectedRoute` (auth + context checks)
   - Done when: app loads, all routes reachable under correct conditions, no TS errors

2. **Task 2** — Supabase auth
3. **Task 3** — Problem bank + setup screen
4. **Task 4** — Monaco editor + Judge0 execution
5. **Task 5** — Voice pipeline (VAD → STT → interviewer → TTS)
6. **Task 6** — Submit + feedback API
7. **Task 7** — Feedback screen + coaching chat
8. **Task 8** — Session persistence

## Key Decisions Log
| Decision | Choice | Reason |
|---|---|---|
| AI provider | Gemini (all) + Groq (STT only) | Groq Whisper ~300ms faster for STT |
| Code editor | Monaco (`@monaco-editor/react`) | Same as VS Code, drop-in React component |
| Code execution | Judge0 RapidAPI free tier | Simple REST, no self-hosting needed for MVP |
| Execution model | Function-only harness | Matches LeetCode UX |
| Voice turn model | Pause-and-send, queue (no barge-in) | Simpler, matches polyprompts pattern |
| Session recovery | Redirect to `/setup` on refresh | Simplest for MVP |
| Problem bank | 10-problem seed (primitives only) | Trees/linked lists need complex harness builders |
| Auth | Supabase email + Google OAuth | Already used in polyprompts |
| Hosting | Vercel | Zero-config serverless functions |
