# Glitch — Progress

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
