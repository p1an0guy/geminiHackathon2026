# Project Overview

**Glitch** is a LeetCode-style technical interview simulator. Users solve coding problems in a Monaco editor while speaking with an AI interviewer via voice, then receive detailed feedback.

## Stack
- React 19 + TypeScript + Vite, deployed on Vercel
- Supabase (auth + session persistence)
- Gemini 2.0 Flash (interviewer reasoning, feedback, coaching chat, TTS)
- Groq `whisper-large-v3-turbo` (STT only)
- `@ricky0123/vad-react` (voice activity detection)
- `@monaco-editor/react` (code editor)
- Judge0 via RapidAPI free tier (code execution)

## Key Files
- `PLAN.md` — full implementation spec (source of truth)
- `V2.md` — deferred features
- `steering/` — context files for AI assistants (this directory)

## Repo Structure
```
src/                  ← Vite client bundle (public)
  screens/
  context/
  services/
  data/problems.json  ← visible problem data only
  types/
data/
  hidden-tests.json   ← server-only, never Vite-bundled
api/                  ← Vercel serverless functions
steering/             ← AI context files
```
