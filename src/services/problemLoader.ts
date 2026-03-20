import type { LeetCodeProblem, Difficulty, Topic } from '../types';
import problems from '../data/problems.json';

const bank = problems as LeetCodeProblem[];

export function getProblems(filters?: { difficulty?: Difficulty; topic?: Topic }): LeetCodeProblem[] {
  return bank.filter(p => {
    if (filters?.difficulty && p.difficulty !== filters.difficulty) return false;
    if (filters?.topic && p.topic !== filters.topic) return false;
    return true;
  });
}

export function getRandomProblem(filters?: { difficulty?: Difficulty; topic?: Topic }): LeetCodeProblem | null {
  const filtered = getProblems(filters);
  if (filtered.length === 0) return null;
  return filtered[Math.floor(Math.random() * filtered.length)];
}

export function getProblemById(id: string): LeetCodeProblem | null {
  return bank.find(p => p.id === id) ?? null;
}
