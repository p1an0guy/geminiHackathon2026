export type SupportedLanguage = 'python' | 'javascript' | 'java' | 'cpp';
export type InterviewerStyle = 'neutral' | 'big_tech' | 'supportive';
export type Difficulty = 'easy' | 'medium' | 'hard';
export type Topic = 'arrays' | 'two-pointers' | 'sliding-window' | 'binary-search' | 'graphs' | 'dynamic-programming';

export interface TestCase {
  input: (number | string | number[] | string[] | number[][])[];
  expected: number | string | number[] | string[] | boolean;
}

export interface HarnessConfig {
  functionName: string;
  inputParams: string;
  outputComparator: 'exact' | 'sorted' | 'set';
}

export interface LeetCodeProblem {
  id: string;
  title: string;
  difficulty: Difficulty;
  topic: Topic;
  description: string;
  examples: {
    input: string;
    output: string;
    explanation?: string;
  }[];
  constraints: string[];
  starterCode: Record<SupportedLanguage, string>;
  visibleTestCases: TestCase[];
  harnessConfig: HarnessConfig;
}

export interface ExecutionResult {
  status: 'pass' | 'fail' | 'runtime_error' | 'compile_error' | 'time_limit_exceeded';
  stdout: string | null;
  stderr: string | null;
  testCase: TestCase;
  passed: boolean;
}

export interface InterviewerTurn {
  role: 'interviewer' | 'user';
  text: string;
  timestamp: number;
}

export interface TechnicalFeedback {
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

export interface SessionRecord {
  id: string;
  user_id: string;
  problem_id: string;
  language: SupportedLanguage;
  interviewer_style: InterviewerStyle;
  final_code: string;
  transcript: InterviewerTurn[];
  execution_results: ExecutionResult[];
  feedback: TechnicalFeedback;
  duration_seconds: number;
  created_at: string;
}

export type SubmitState = 'idle' | 'executing' | 'scoring' | 'saving' | 'done' | 'error';

export type LiveConnectionState = 'disconnected' | 'connecting' | 'connected' | 'reconnecting' | 'error';

export interface InterviewState {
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
  submitState: SubmitState;
  submitError: string | null;
  // Live API state
  liveConnectionState: LiveConnectionState;
  isModelSpeaking: boolean;
  inputTranscriptDraft: string;
  outputTranscriptDraft: string;
  voiceError: string | null;
}
