import { useState } from 'react';
import Editor from '@monaco-editor/react';
import { useInterview } from '../context/InterviewContext';
import { executeCode } from '../services/judge0';
import type { ExecutionResult } from '../types';

const MONACO_LANGUAGE: Record<string, string> = {
  python: 'python',
  javascript: 'javascript',
  java: 'java',
  cpp: 'cpp',
};

export default function InterviewScreen() {
  const { state, dispatch } = useInterview();
  const [running, setRunning] = useState(false);
  const [runError, setRunError] = useState('');
  const [results, setResults] = useState<ExecutionResult[]>([]);

  const problem = state.problem!;

  const handleRun = async () => {
    setRunning(true);
    setRunError('');
    try {
      const res = await executeCode(state.code, state.language, problem.id, 'run');
      setResults(res);
      dispatch({ type: 'SET_EXECUTION_RESULTS', results: res });
    } catch (e) {
      setRunError(e instanceof Error ? e.message : 'Execution failed');
    } finally {
      setRunning(false);
    }
  };

  return (
    <div style={{ display: 'flex', height: '100vh' }}>
      {/* Left pane: problem */}
      <div style={{ width: '40%', overflowY: 'auto', padding: '1rem', borderRight: '1px solid #ccc' }}>
        <h2>{problem.title}</h2>
        <p><strong>{problem.difficulty}</strong> · {problem.topic}</p>
        <div dangerouslySetInnerHTML={{ __html: problem.description.replace(/\n/g, '<br/>') }} />
        {problem.examples.map((ex, i) => (
          <div key={i}>
            <strong>Example {i + 1}:</strong>
            <pre>Input: {ex.input}{'\n'}Output: {ex.output}{ex.explanation ? `\nExplanation: ${ex.explanation}` : ''}</pre>
          </div>
        ))}
        <div>
          <strong>Constraints:</strong>
          <ul>{problem.constraints.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </div>
      </div>

      {/* Right pane: editor + run */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '0.5rem', borderBottom: '1px solid #ccc' }}>
          <button onClick={handleRun} disabled={running}>
            {running ? 'Running...' : 'Run'}
          </button>
          <span style={{ marginLeft: '1rem' }}>{state.language}</span>
        </div>
        <div style={{ flex: 1 }}>
          <Editor
            height="100%"
            language={MONACO_LANGUAGE[state.language]}
            value={state.code}
            onChange={val => dispatch({ type: 'SET_CODE', code: val ?? '' })}
            options={{ minimap: { enabled: false }, fontSize: 14 }}
          />
        </div>
        {/* Results panel */}
        <div style={{ height: '200px', overflowY: 'auto', padding: '0.5rem', borderTop: '1px solid #ccc' }}>
          {runError && <p style={{ color: 'red' }}>{runError}</p>}
          {results.length > 0 && results.map((r, i) => (
            <div key={i} style={{ color: r.passed ? 'green' : 'red' }}>
              Test {i + 1}: {r.passed ? 'PASS' : r.status === 'compile_error' ? 'Compile Error' : r.status === 'runtime_error' ? 'Runtime Error' : 'FAIL'}
              {r.stderr && <pre style={{ fontSize: '0.8em' }}>{r.stderr}</pre>}
              {!r.passed && r.stdout && r.status === 'fail' && <pre style={{ fontSize: '0.8em' }}>{r.stdout}</pre>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
