# LeetCode Interview Simulator — Project Spec & Implementation Plan

## Problem Statement
Build a web app that simulates a real technical coding interview — the user solves a LeetCode-style problem in a code editor while speaking with an AI interviewer via voice, then receives detailed feedback afterward.

---

## MVP Scope

**In MVP:**
- Supabase auth (email/password + Google OAuth)
- Problem bank: 10-problem seed (arrays, strings, numbers only — no pointer structures)
- Setup screen: difficulty, topic, language, interviewer style
- Monaco Editor + Judge0 code execution (function-only harness model)
- Voice pipeline: VAD → Gemini STT → Gemini interviewer → Gemini TTS
- Feedback screen: 6-category scoring via Gemini
- Post-interview coaching chat via Gemini
- Session persistence to Supabase
- Session recovery: redirect to `/setup` on missing context (refresh mid-session loses progress)

See `V2.md` for deferred features.

---

## Tech Stack

| Concern | Tool |
|---|---|
| Frontend | React 19 + TypeScript + Vite |
| Routing | React Router v7 |
| Hosting | Vercel (serverless functions in `/api`) |
| Code editor | `@monaco-editor/react` |
| Code execution | Judge0 (RapidAPI free tier) |
| Auth + DB | Supabase |
| STT | Gemini 2.0 Flash (multimodal audio) |
| TTS + Interviewer + Feedback + Chat | Gemini 2.0 Flash / 2.5 Flash TTS |
| VAD | `@ricky0123/vad-react` |

---

## Server / Client Boundary

**Client-side only (no secrets, Vite-bundled):**
- Mic capture + VAD (`@ricky0123/vad-react`)
- TTS audio playback (streams from `/api/tts`)
- Monaco editor state
- Local interview session state (React Context)
- `src/data/problems.json` — visible problem data only (no hidden tests)

**Server-side only (Vercel functions, never bundled by Vite):**
- `data/hidden-tests.json` — hidden test cases keyed by `problem_id`, imported only by `api/execute.js`
- Gemini STT (`/api/stt`)
- Gemini interviewer reasoning (`/api/interviewer`)
- Gemini TTS (`/api/tts`)
- Gemini feedback scoring (`/api/feedback`)
- Gemini coaching chat (`/api/chat`)
- Judge0 proxy + harness generation (`/api/execute`)

**Rule:** The client never sends test cases to `/api/execute`. It sends only `{ code, language, problemId, mode }`. The server loads both visible and hidden tests by `problemId` from its own data files.

---

## Execution Model: Function-Only (Harness Model)

Users write only the function body, exactly like LeetCode. `/api/execute` wraps the user's code in a generated harness per language that:
1. Calls the function with each test case's input
2. Compares the return value to the expected output
3. Prints `PASS` or `FAIL: got X expected Y` to stdout for each case

**MVP constraint:** All MVP problems use only primitive input types (arrays, strings, numbers, matrices of numbers). No linked lists, trees, or pointer structures — those require language-specific input builders and are deferred to v2.

**Harness generation is done server-side in `api/execute.js`**. The client never sees harness code or hidden tests.

Example harness (Python, Two Sum):
```python
# --- user code injected here ---
def twoSum(nums, target):
    pass  # replaced by user's code

# --- generated harness ---
import json
cases = [
  {"input": [[2,7,11,15], 9], "expected": [0,1]},
  {"input": [[3,2,4], 6], "expected": [1,2]},
]
for case in cases:
    result = twoSum(*case["input"])
    if sorted(result) == sorted(case["expected"]):
        print("PASS")
    else:
        print(f"FAIL: got {result} expected {case['expected']}")
```

Each problem's `harnessConfig` defines how to unpack inputs and compare outputs. All MVP problems use one of three comparators: `exact`, `sorted`, or `set`.

---

## File Structure

```
src/                          ← Vite client bundle (everything here is public)
  screens/
    HomeScreen.tsx            ← login/signup UI
    SetupScreen.tsx           ← difficulty, topic, language, interviewer style
    PreInterviewScreen.tsx    ← mic permission check, problem preview, interviewer intro
    InterviewScreen.tsx       ← split pane: problem + editor + voice bar
    FeedbackScreen.tsx        ← scores + coaching chat
  context/
    InterviewContext.tsx      ← InterviewState + useReducer
  services/
    gemini.ts                 ← calls /api/tts, /api/interviewer, /api/feedback, /api/chat
    judge0.ts                 ← calls /api/execute
    audioRecorder.ts          ← mic capture helpers (ported from polyprompts)
    supabase.ts               ← auth + session write
    problemLoader.ts          ← loads/filters src/data/problems.json
  data/
    problems.json             ← 10-problem seed (LeetCodeProblem[], NO hidden tests)
  types/
    index.ts                  ← all shared types

data/                         ← server-only, never touched by Vite
  hidden-tests.json           ← { [problem_id]: TestCase[] }

api/                          ← Vercel serverless functions
  stt.js                      ← Gemini STT transcription
  interviewer.js              ← Gemini interviewer reasoning
  tts.js                      ← Gemini TTS audio stream
  feedback.js                 ← Gemini structured feedback scoring
  chat.js                     ← Gemini coaching chat (relevance-gated)
  execute.js                  ← Judge0 proxy + harness generation + hidden test lookup
```

---

## Core Types

```typescript
type SupportedLanguage = 'python' | 'javascript' | 'java' | 'cpp';
type InterviewerStyle = 'neutral' | 'big_tech' | 'supportive';
type Difficulty = 'easy' | 'medium' | 'hard';
type Topic = 'arrays' | 'two-pointers' | 'sliding-window' | 'binary-search' | 'graphs' | 'dynamic-programming';

// MVP: input is always an array of primitives/arrays-of-primitives (no linked lists, trees)
interface TestCase {
  input: (number | string | number[] | string[] | number[][])[];
  expected: number | string | number[] | string[] | boolean;
}

interface HarnessConfig {
  functionName: string;
  // Comma-separated parameter names matching the function signature, e.g. "nums, target"
  inputParams: string;
  // How to compare return value to expected
  outputComparator: 'exact' | 'sorted' | 'set';
}

// Stored in src/data/problems.json (client-visible)
interface LeetCodeProblem {
  id: string;                     // e.g. "two-sum"
  title: string;
  difficulty: Difficulty;
  topic: Topic;
  description: string;            // original markdown (not verbatim LeetCode)
  examples: {
    input: string;                // human-readable display string
    output: string;
    explanation?: string;
  }[];
  constraints: string[];
  starterCode: Record<SupportedLanguage, string>;  // function signature only
  visibleTestCases: TestCase[];   // 2–3 cases, shown in Run panel
  harnessConfig: HarnessConfig;
}

// Stored in data/hidden-tests.json (server-only)
type HiddenTestsFile = Record<string, TestCase[]>;  // keyed by problem id

interface ExecutionResult {
  status: 'pass' | 'fail' | 'runtime_error' | 'compile_error' | 'time_limit_exceeded';
  stdout: string | null;
  stderr: string | null;
  testCase: TestCase;
  passed: boolean;
}

interface InterviewerTurn {
  role: 'interviewer' | 'user';
  text: string;
  timestamp: number;
}

interface TechnicalFeedback {
  correctness: number;              // 0–100
  time_complexity: number;
  space_complexity: number;
  code_quality: number;
  communication: number;
  problem_solving_approach: number;
  overall_score: number;            // average of above
  big_o_analysis: string;
  best_part_quote: string;
  best_part_explanation: string;
  worst_part_quote: string;
  worst_part_explanation: string;
  what_went_well: string;
  needs_improvement: string;
  summary: string;
  confidence_score: number;
}

interface SessionRecord {
  id: string;
  user_id: string;
  problem_id: string;
  // Note: problem_id only; no snapshot of problem content.
  // If the problem bank changes, old sessions may not replay correctly.
  // Full problem snapshotting deferred to v2 alongside session history.
  language: SupportedLanguage;
  interviewer_style: InterviewerStyle;
  final_code: string;
  transcript: InterviewerTurn[];
  execution_results: ExecutionResult[];
  feedback: TechnicalFeedback;
  duration_seconds: number;
  created_at: string;
}

interface InterviewState {
  problem: LeetCodeProblem | null;
  language: SupportedLanguage;
  interviewerStyle: InterviewerStyle;
  code: string;
  turns: InterviewerTurn[];
  executionResults: ExecutionResult[];
  isRecording: boolean;
  isTTSPlaying: boolean;
  isTranscribing: boolean;
  isInterviewerThinking: boolean;
  feedback: TechnicalFeedback | null;
  submitState: 'idle' | 'executing' | 'scoring' | 'saving' | 'done' | 'error';
  submitError: string | null;
}
```

---

## Session State Machine

```
idle
  └─[user logs in]──────────────────────► authenticated (HomeScreen)

authenticated
  └─[Start Interview]────────────────────► setup (SetupScreen)

setup
  └─[submit config]──────────────────────► loading_problem

loading_problem
  ├─[problem found]──────────────────────► pre_interview (PreInterviewScreen)
  └─[error]──────────────────────────────► setup (show error toast)

pre_interview
  ├─[mic denied]─────────────────────────► pre_interview (show permission error, block Start)
  └─[Start]──────────────────────────────► interviewer_intro

interviewer_intro  (TTS reads problem aloud, VAD disabled)
  └─[TTS ends]───────────────────────────► active_interview

active_interview  (VAD armed)
  ├─[VAD: speech end]────────────────────► transcribing
  └─[Submit button]──────────────────────► submitting

transcribing
  ├─[STT success]────────────────────────► interviewer_thinking
  └─[STT error]──────────────────────────► active_interview (toast, re-arm VAD)

interviewer_thinking
  └─[Gemini reply]───────────────────────► interviewer_speaking

interviewer_speaking  (TTS playing, VAD disabled)
  └─[TTS ends]───────────────────────────► active_interview (re-arm VAD)

submitting
  ├─[Judge0 fails]───────────────────────► active_interview (toast: "Execution failed, try again")
  ├─[Judge0 ok → Gemini fails]───────────► feedback_error (retry feedback button; no re-execution needed)
  └─[Judge0 ok → Gemini ok → Supabase]───► feedback_ready (Supabase failure is non-blocking toast only)

feedback_ready (FeedbackScreen)
  └─[coaching chat]──────────────────────► coaching_chat (ongoing, same screen)
```

**Session recovery:** If a user navigates directly to `/pre-interview`, `/interview`, or `/feedback` with no problem in context (e.g. after a refresh), `ProtectedRoute` redirects to `/setup`. In-progress interview state is not persisted across refreshes in MVP.

---

## API Contracts

### `POST /api/stt`
```
Request:  multipart/form-data { audio: Blob (webm/wav) }
Response: { transcript: string }
Errors:   400 missing audio | 502 Gemini error
```

### `POST /api/interviewer`
```
Request: {
  problemTitle: string,
  problemDescription: string,
  language: SupportedLanguage,
  interviewerStyle: InterviewerStyle,
  turns: InterviewerTurn[],
  currentCode: string
}
Response: { reply: string }
Errors:   400 missing fields | 502 Gemini error
```

### `POST /api/tts`
```
Request:  { text: string, style: InterviewerStyle }
Response: audio/mpeg stream
Errors:   400 missing text | 502 Gemini error
```

### `POST /api/feedback`
```
Request: {
  problemTitle: string,
  problemDescription: string,
  language: SupportedLanguage,
  finalCode: string,
  transcript: InterviewerTurn[],
  executionResults: ExecutionResult[]
}
Response: TechnicalFeedback  (strict Gemini JSON schema output)
Errors:   400 missing fields | 502 Gemini error | 502 invalid JSON
```

### `POST /api/chat`
```
Request: {
  messages: { role: 'user' | 'assistant', content: string }[],
  context: {
    problemTitle: string,
    finalCode: string,
    feedback: TechnicalFeedback,
    transcript: InterviewerTurn[]
  }
}
Response: { reply: string, blocked?: boolean }
Errors:   400 no messages | 502 Gemini error
```

### `POST /api/execute`
```
Request:  { code: string, language: SupportedLanguage, problemId: string, mode: 'run' | 'submit' }
Response: { results: ExecutionResult[] }
Errors:   400 missing fields | 404 unknown problemId | 429 Judge0 rate limit | 502 Judge0 error

- Client never sends test cases. Server loads them by problemId.
- 'run'    → visible test cases only (from src/data/problems.json, co-located with api/)
- 'submit' → visible + hidden test cases (hidden from data/hidden-tests.json)
```

---

## Judge0 Integration

**Language ID mapping:**
| Language | Judge0 ID |
|---|---|
| Python | 71 (Python 3.8) |
| JavaScript | 63 (Node.js 12) |
| Java | 62 (Java 13) |
| C++ | 54 (C++ 17) |

**Execution flow in `api/execute.js`:**
1. Load test cases by `problemId` (visible only for `run`, all for `submit`)
2. Generate harness: inject user `code` + harness template for the given language
3. Submit batch to Judge0 `POST /submissions/batch`
4. Poll `GET /submissions/batch?tokens=...` every 1s, max 10s timeout
5. Map Judge0 status codes → `ExecutionResult.status`
6. Return `{ results: ExecutionResult[] }`

**Limits:** Max 10 test cases per problem. Judge0 429 returns `{ error: 'Rate limit reached' }` to client.

> **Note:** Judge0 free tier (50 submissions/day on RapidAPI) will be hit quickly during local development and demos. Consider a local Judge0 instance via Docker for development.

---

## Voice Pipeline

```
PreInterviewScreen:
  getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
  → granted: proceed to InterviewScreen
  → denied: show "Microphone access required" error, block Start button

InterviewScreen on mount:
  1. POST /api/tts (problem intro text) → play audio (isTTSPlaying=true, VAD disabled)
  2. On audio end → arm VAD (isTTSPlaying=false)

VAD onSpeechEnd(audioBlob):
  1. isRecording=false, isTranscribing=true
  2. POST /api/stt → transcript
  3. Append { role: 'user', text: transcript } to turns
  4. isTranscribing=false, isInterviewerThinking=true
  5. POST /api/interviewer → reply
  6. Append { role: 'interviewer', text: reply } to turns
  7. isInterviewerThinking=false
  8. POST /api/tts(reply) → play audio (isTTSPlaying=true, VAD disabled)
  9. On audio end → isTTSPlaying=false, re-arm VAD

VAD is disabled whenever isTTSPlaying=true (queue model, no barge-in in MVP)
```

---

## Supabase Schema

```sql
create table sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  problem_id text not null,
  language text not null,
  interviewer_style text not null,
  final_code text not null,
  transcript jsonb not null default '[]',
  execution_results jsonb not null default '[]',
  feedback jsonb not null,
  duration_seconds integer not null,
  created_at timestamptz not null default now()
);

alter table sessions enable row level security;

create policy "users can insert own sessions"
  on sessions for insert
  with check (auth.uid() = user_id);

create policy "users can read own sessions"
  on sessions for select
  using (auth.uid() = user_id);
```

Sessions are write-once. A retry creates a new row. Supabase write failure is non-blocking.

> **Note:** `SessionRecord` stores `problem_id` only, not a snapshot of the problem content. If the problem bank is updated, old sessions may not replay correctly. Full problem snapshotting is deferred to v2 alongside session history review.

---

## Problem Bank (10-Problem MVP Seed)

All problems use only primitive input types (arrays, strings, numbers). No linked lists or trees in MVP.

| # | Problem | Difficulty | Topic |
|---|---|---|---|
| 1 | Two Sum | Easy | arrays |
| 2 | Best Time to Buy and Sell Stock | Easy | sliding-window |
| 3 | Valid Palindrome | Easy | two-pointers |
| 4 | Binary Search | Easy | binary-search |
| 5 | Maximum Subarray | Easy | dynamic-programming |
| 6 | Number of Islands | Medium | graphs |
| 7 | Longest Substring Without Repeating Characters | Medium | sliding-window |
| 8 | Find Minimum in Rotated Sorted Array | Medium | binary-search |
| 9 | Climbing Stairs | Easy | dynamic-programming |
| 10 | 3Sum | Medium | two-pointers |

Each problem requires:
- Original description (not verbatim LeetCode)
- `starterCode` in all 4 languages (function signature only)
- `harnessConfig` (functionName, inputParams, outputComparator)
- 2–3 `visibleTestCases` in `src/data/problems.json`
- 3–7 hidden test cases in `data/hidden-tests.json`

---

## Protected Routes

Missing context (no problem loaded) on `/pre-interview`, `/interview`, or `/feedback` redirects to `/setup`.

| Route | Screen | Auth required | Context required |
|---|---|---|---|
| `/` | HomeScreen | No | No |
| `/setup` | SetupScreen | Yes | No |
| `/pre-interview` | PreInterviewScreen | Yes | problem in context |
| `/interview` | InterviewScreen | Yes | problem in context |
| `/feedback` | FeedbackScreen | Yes | feedback in context |

---

## Task Breakdown

### Task 1: Project scaffold + routing
- **Objective:** Bootstrap project, install all deps, stub all screens, wire context and types
- **Implementation:** `package.json` with all deps; stub screens; full types in `src/types/index.ts`; `InterviewContext` with useReducer; React Router with `ProtectedRoute` enforcing both auth and context checks per the route table above
- **Demo:** App loads, all routes reachable when conditions met, redirect to `/setup` on missing context, no TypeScript errors

### Task 2: Supabase auth
- **Objective:** Working login/signup on HomeScreen
- **Implementation:** `supabase.ts` client; email/password + Google OAuth; `ProtectedRoute` reads Supabase session; logout button
- **Demo:** Sign up, log in, log out; unauthenticated users cannot reach `/setup` or beyond

### Task 3: Problem bank + setup screen
- **Objective:** Populate `problems.json` with 10-problem seed, build SetupScreen
- **Implementation:** All 10 problems with valid `starterCode` × 4 languages, `visibleTestCases`, `harnessConfig`; `data/hidden-tests.json` with 3–7 hidden cases per problem; `problemLoader.ts` filters by difficulty + topic; SetupScreen form dispatches to context and navigates to `/pre-interview`
- **Demo:** All 10 problems load and filter correctly; selected problem in context with correct starter code

### Task 4: Monaco editor + Judge0 execution
- **Objective:** Split-pane InterviewScreen with working Run button
- **Implementation:** `@monaco-editor/react` initialized with `starterCode[language]`; `api/execute.js` with harness generation + Judge0 batch polling; Run executes visible cases only; results panel below editor
- **Demo:** User writes code, clicks Run, sees per-test-case pass/fail

### Task 5: Voice pipeline
- **Objective:** Full VAD → STT → interviewer → TTS loop
- **Implementation:** `PreInterviewScreen` requests mic permission with error state; `@ricky0123/vad-react` in InterviewScreen; `api/stt.js` (Gemini 2.0 Flash multimodal); `api/interviewer.js` (Gemini, prompt varies by `interviewerStyle`); `api/tts.js` (Gemini TTS stream); VAD disabled during TTS playback; voice bar UI
- **Demo:** Interviewer reads problem aloud on session start; user speaks, interviewer responds contextually

### Task 6: Submit + feedback
- **Objective:** Submit runs all test cases and generates structured feedback
- **Implementation:** Submit triggers `mode: 'submit'`; `submitState` tracks `executing → scoring → saving → done`; `api/feedback.js` with Gemini strict JSON schema; Judge0 failure keeps user in interview; Gemini failure shows retry button; Supabase failure shows toast only
- **Demo:** Submit → all test cases run → FeedbackScreen shows 6-category scores; each failure mode shows correct UI

### Task 7: Feedback screen + coaching chat
- **Objective:** Display 6-category scores and enable post-interview chat
- **Implementation:** Score cards for all 6 categories; `api/chat.js` with Gemini + relevance gating; chat UI on FeedbackScreen
- **Demo:** Scores visible; user asks follow-up, gets contextual answer; off-topic messages blocked

### Task 8: Session persistence
- **Objective:** Write completed session to Supabase after feedback generated
- **Implementation:** On `submitState === 'done'`, write `SessionRecord` via `supabase.ts`; failure is non-blocking with toast warning
- **Demo:** Session row in Supabase after completing interview; write failure shows toast but does not block feedback

---

## Acceptance Criteria

| Area | Check |
|---|---|
| Auth | Unauthenticated users redirected to `/` from all protected routes |
| Auth | Email/password and Google OAuth both work |
| Context recovery | Navigating to `/interview` or `/feedback` without context redirects to `/setup` |
| Hidden tests | `data/hidden-tests.json` is not accessible from the browser |
| Hidden tests | Client never sends test cases; server loads by `problemId` |
| Hidden tests | Submit uses hidden + visible; Run uses visible only |
| Problem bank | All 10 problems have valid `starterCode` for all 4 languages |
| Problem bank | All 10 problems have ≥2 visible and ≥3 hidden test cases |
| Execution | All 4 Judge0 language IDs execute correctly |
| Execution | Harness correctly wraps user function and compares return values |
| Execution | Judge0 429 surfaces a user-facing error, not a crash |
| Voice | Mic permission denial shows error state on PreInterviewScreen |
| Voice | VAD does not fire while TTS is playing |
| Submit | Judge0 failure keeps user in interview with retry option |
| Submit | Gemini feedback failure shows retry feedback button (no re-execution) |
| Submit | Supabase write failure shows toast but does not block feedback screen |
| Feedback | Gemini returns valid `TechnicalFeedback` JSON on every submit |
| Feedback | Malformed Gemini JSON surfaces an error, not a crash |
| Chat | Off-topic messages blocked with polite refusal |
| Persistence | `SessionRecord` written to Supabase after every successful interview |
| Persistence | RLS prevents users from reading other users' sessions |

---

## Reference
- Inspired by [polyprompts](https://github.com/matthew-plusprogramming/polyprompts) — behavioral interview simulator using the same React + Vite + Vercel serverless pattern
- `audioRecorder.ts` and VAD integration ported from polyprompts
- `api/feedback.js` and `api/chat.js` follow the same structured-output and relevance-gating patterns as polyprompts
