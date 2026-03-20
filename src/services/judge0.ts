import type { ExecutionResult, SupportedLanguage } from '../types';

export async function executeCode(
  code: string,
  language: SupportedLanguage,
  problemId: string,
  mode: 'run' | 'submit'
): Promise<ExecutionResult[]> {
  const res = await fetch('/api/execute', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code, language, problemId, mode }),
  });

  if (res.status === 429) throw new Error('Rate limit reached. Try again later.');
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error((data as { error?: string }).error ?? 'Execution failed');
  }

  const data = await res.json();
  return data.results as ExecutionResult[];
}
