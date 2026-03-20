import { createContext, useContext, useReducer, type ReactNode } from 'react';
import type {
  InterviewState,
  LeetCodeProblem,
  SupportedLanguage,
  InterviewerStyle,
  InterviewerTurn,
  ExecutionResult,
  TechnicalFeedback,
  SubmitState,
} from '../types';

const initialState: InterviewState = {
  problem: null,
  language: 'python',
  interviewerStyle: 'neutral',
  code: '',
  turns: [],
  executionResults: [],
  isRecording: false,
  isTTSPlaying: false,
  isTranscribing: false,
  isInterviewerThinking: false,
  feedback: null,
  submitState: 'idle',
  submitError: null,
};

type Action =
  | { type: 'SET_PROBLEM'; problem: LeetCodeProblem }
  | { type: 'SET_LANGUAGE'; language: SupportedLanguage }
  | { type: 'SET_INTERVIEWER_STYLE'; style: InterviewerStyle }
  | { type: 'SET_CODE'; code: string }
  | { type: 'ADD_TURN'; turn: InterviewerTurn }
  | { type: 'SET_EXECUTION_RESULTS'; results: ExecutionResult[] }
  | { type: 'SET_RECORDING'; value: boolean }
  | { type: 'SET_TTS_PLAYING'; value: boolean }
  | { type: 'SET_TRANSCRIBING'; value: boolean }
  | { type: 'SET_INTERVIEWER_THINKING'; value: boolean }
  | { type: 'SET_FEEDBACK'; feedback: TechnicalFeedback }
  | { type: 'SET_SUBMIT_STATE'; state: SubmitState; error?: string }
  | { type: 'RESET' };

function reducer(state: InterviewState, action: Action): InterviewState {
  switch (action.type) {
    case 'SET_PROBLEM':
      return { ...state, problem: action.problem, code: action.problem.starterCode[state.language] };
    case 'SET_LANGUAGE':
      return { ...state, language: action.language, code: state.problem?.starterCode[action.language] ?? '' };
    case 'SET_INTERVIEWER_STYLE':
      return { ...state, interviewerStyle: action.style };
    case 'SET_CODE':
      return { ...state, code: action.code };
    case 'ADD_TURN':
      return { ...state, turns: [...state.turns, action.turn] };
    case 'SET_EXECUTION_RESULTS':
      return { ...state, executionResults: action.results };
    case 'SET_RECORDING':
      return { ...state, isRecording: action.value };
    case 'SET_TTS_PLAYING':
      return { ...state, isTTSPlaying: action.value };
    case 'SET_TRANSCRIBING':
      return { ...state, isTranscribing: action.value };
    case 'SET_INTERVIEWER_THINKING':
      return { ...state, isInterviewerThinking: action.value };
    case 'SET_FEEDBACK':
      return { ...state, feedback: action.feedback };
    case 'SET_SUBMIT_STATE':
      return { ...state, submitState: action.state, submitError: action.error ?? null };
    case 'RESET':
      return initialState;
    default:
      return state;
  }
}

interface InterviewContextValue {
  state: InterviewState;
  dispatch: React.Dispatch<Action>;
}

const InterviewContext = createContext<InterviewContextValue | null>(null);

export function InterviewProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, initialState);
  return (
    <InterviewContext.Provider value={{ state, dispatch }}>
      {children}
    </InterviewContext.Provider>
  );
}

export function useInterview() {
  const ctx = useContext(InterviewContext);
  if (!ctx) throw new Error('useInterview must be used within InterviewProvider');
  return ctx;
}
