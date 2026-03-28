# Gemini Live API Migration — Progress

## Status: Implementation Complete — Needs End-to-End Testing

## Tasks

| # | Task | Status | Notes |
|---|------|--------|-------|
| 1 | Add Live API bootstrap endpoint (`api/live-token.js`) | done | Ephemeral token with locked constraints |
| 2 | Add client Live session service (`src/services/live.ts`) | done | SDK-typed callbacks, audio playback, interruption |
| 3 | Add feature flag and env plumbing | done | `VITE_USE_GEMINI_LIVE` + `VITE_USE_GEMINI_LIVE_FALLBACK` |
| 4 | Refactor InterviewScreen for Live mode | done | Dual-path: Live + legacy, feature-flagged |
| 4a | Update reducer and shared types | done | 8 new actions, 5 new state fields, `LiveConnectionState` type |
| 5 | Move interviewer intro into Live session | done | `sendText()` after connect, no local TTS |
| 6 | Map Live events into transcript state | done | Partials as drafts, finalized as turns |
| 7 | Add interruption behavior | done | Stop audio, clear drafts, discard stale chunks |
| 7a | Clarify VAD role in Live mode | done | No VAD in Live path, continuous mic streaming |
| 8 | Keep submit/feedback/persistence unchanged | done | No changes to execute/feedback/chat/supabase |
| 9 | Keep fallback endpoints during rollout | done | stt.js/interviewer.js/tts.js untouched |
| 10 | Add failure handling | done | Retry UI, error overlay |
| 10a | Define fallback UX | done | Banner + auto-switch to legacy mode |
| 11 | Update shared types | done | Merged into 4a |
| 12 | Typecheck + build verification | done | Clean typecheck, lint (0 errors), build passes |

## Files Changed

| File | Change |
|------|--------|
| `api/live-token.js` | **New** — ephemeral token endpoint |
| `src/services/live.ts` | **New** — Live API client service |
| `src/types/index.ts` | Added `LiveConnectionState`, extended `InterviewState` |
| `src/context/InterviewContext.tsx` | Added 8 reducer actions, 5 state fields |
| `src/screens/InterviewScreen.tsx` | Dual-path Live + legacy, transcript drafts, error/fallback UI |
| `.env.example` | Added `VITE_USE_GEMINI_LIVE`, `VITE_USE_GEMINI_LIVE_FALLBACK` |

## Files NOT Changed (verified)

- `api/stt.js`, `api/interviewer.js`, `api/tts.js` — legacy fallback, untouched
- `api/execute.js`, `api/feedback.js`, `api/chat.js` — unchanged
- `src/services/supabase.ts`, `src/services/judge0.ts` — unchanged
- `src/services/gemini.ts` — unchanged (still used by legacy path)

## Findings

- `@google/genai@1.46.0` supports Live API with typed `LiveServerMessage`
- Audio comes as base64 PCM16 in `modelTurn.parts[].inlineData.data`
- Transcription comes on `serverContent.inputTranscription` / `outputTranscription`
- Interruption signaled via `serverContent.interrupted`
- `turnComplete` on serverContent indicates finalized turns
- Model used: `gemini-2.5-flash-preview-native-audio-dialog`
- Token creation uses `v1alpha` API version with `liveConnectConstraints`

## Bugs Fixed (review round 1)

1. **Transcription finalization** — Was using `turnComplete` as finality signal; now uses `transcription.finished` per SDK type. Input partials now accumulated properly. Output accumulation no longer concatenates (API sends cumulative text per event, not incremental).
2. **Fallback-to-legacy path** — `introPlayedRef.current` now reset to `false` when falling back, so the legacy init effect actually runs.
3. **Session teardown on error/close** — `onerror`/`onclose` now call `teardown()` to null out session and stop audio context. Mic stream stopped on `disconnected`/`error` connection state changes.
4. **Progress doc honesty** — Status changed from "Ready for Manual Testing" to "Needs End-to-End Testing".

## Next Steps

1. Set `VITE_USE_GEMINI_LIVE=true` in `.env.local`
2. Add `GEMINI_API_KEY` to `.env.local`
3. Run `vercel dev` or deploy to Vercel (serverless functions needed)
4. Manual end-to-end test per Task 12 checklist
5. If stable, remove legacy endpoints in a follow-up
