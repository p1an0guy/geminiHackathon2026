# Core Types

All types live in `src/types/index.ts`.

```typescript
type SupportedLanguage = 'python' | 'javascript' | 'java' | 'cpp';
type InterviewerStyle = 'neutral' | 'big_tech' | 'supportive';
type Difficulty = 'easy' | 'medium' | 'hard';
type Topic = 'arrays' | 'two-pointers' | 'sliding-window' | 'binary-search' | 'graphs' | 'dynamic-programming';

// MVP: primitives only — no linked lists or trees
interface TestCase {
  input: (number | string | number[] | string[] | number[][])[];
  expected: number | string | number[] | string[] | boolean;
}

interface HarnessConfig {
  functionName: string;       // e.g. "twoSum"
  inputParams: string;        // e.g. "nums, target"
  outputComparator: 'exact' | 'sorted' | 'set';
}

// src/data/problems.json — client-visible
interface LeetCodeProblem {
  id: string;
  title: string;
  difficulty: Difficulty;
  topic: Topic;
  description: string;        // original markdown, not verbatim LeetCode
  examples: { input: string; output: string; explanation?: string }[];
  constraints: string[];
  starterCode: Record<SupportedLanguage, string>;  // function signature only
  visibleTestCases: TestCase[];                    // 2–3 cases
  harnessConfig: HarnessConfig;
}

// data/hidden-tests.json — server-only
type HiddenTestsFile = Record<string, TestCase[]>;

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
  correctness: number;
  time_complexity: number;
  space_complexity: number;
  code_quality: number;
  communication: number;
  problem_solving_approach: number;
  overall_score: number;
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
  problem_id: string;         // no content snapshot in MVP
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
