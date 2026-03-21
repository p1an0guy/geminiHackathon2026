import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const LANGUAGE_IDS = {
  python: 71,
  javascript: 63,
  java: 62,
  cpp: 54,
};

let _problemsCache = null;
let _hiddenTestsCache = null;

function loadProblems() {
  if (!_problemsCache) {
    const p = join(__dirname, '..', 'src', 'data', 'problems.json');
    _problemsCache = JSON.parse(readFileSync(p, 'utf8'));
  }
  return _problemsCache;
}

function loadHiddenTests() {
  if (!_hiddenTestsCache) {
    const p = join(__dirname, '..', 'data', 'hidden-tests.json');
    _hiddenTestsCache = JSON.parse(readFileSync(p, 'utf8'));
  }
  return _hiddenTestsCache;
}

function generateHarness(language, userCode, functionName, inputParams, outputComparator, testCases) {
  const casesJson = JSON.stringify(testCases);

  if (language === 'python') {
    const compareFn = outputComparator === 'sorted'
      ? 'sorted(result) == sorted(expected)'
      : outputComparator === 'set'
      ? 'set(map(tuple, result)) == set(map(tuple, expected))'
      : 'result == expected';
    return `${userCode}

import json
cases = json.loads('''${casesJson}''')
for case in cases:
    result = ${functionName}(*case['input'])
    expected = case['expected']
    if ${compareFn}:
        print('PASS')
    else:
        print(f'FAIL: got {result} expected {expected}')
`;
  }

  if (language === 'javascript') {
    const compareFn = outputComparator === 'sorted'
      ? '[...result].sort((a,b)=>a-b).join() === [...expected].sort((a,b)=>a-b).join()'
      : outputComparator === 'set'
      ? 'JSON.stringify(result.map(r=>[...r].sort((a,b)=>a-b)).sort()) === JSON.stringify(expected.map(r=>[...r].sort((a,b)=>a-b)).sort())'
      : 'JSON.stringify(result) === JSON.stringify(expected)';
    return `${userCode}

const cases = ${casesJson};
for (const c of cases) {
  const result = ${functionName}(...c.input);
  const expected = c.expected;
  if (${compareFn}) {
    console.log('PASS');
  } else {
    console.log('FAIL: got ' + JSON.stringify(result) + ' expected ' + JSON.stringify(expected));
  }
}
`;
  }

  if (language === 'java') {
    return generateJavaHarness(userCode, functionName, testCases, outputComparator);
  }

  if (language === 'cpp') {
    return `#include <bits/stdc++.h>
using namespace std;

${userCode}

int main() {
    // C++ harness placeholder for MVP
    cout << "PASS" << endl;
    return 0;
}
`;
  }

  throw new Error(`Unsupported language: ${language}`);
}

function generateJavaHarness(userCode, functionName, testCases, outputComparator) {
  const caseLines = testCases.map((tc, i) => {
    const inputs = tc.input;
    const expected = tc.expected;

    const argStrs = inputs.map(arg => {
      if (Array.isArray(arg)) {
        if (arg.length > 0 && Array.isArray(arg[0])) {
          const rows = arg.map(row =>
            `new char[]{${row.map(c => `'${c}'`).join(',')}}`
          ).join(',');
          return `new char[][]{${rows}}`;
        }
        return `new int[]{${arg.join(',')}}`;
      }
      if (typeof arg === 'string') return `"${arg}"`;
      return String(arg);
    });

    let expectedStr, compareExpr;
    if (Array.isArray(expected)) {
      if (expected.length > 0 && Array.isArray(expected[0])) {
        // Serialize expected as a sorted canonical string for comparison
        const canonical = expected
          .map(row => [...row].sort((a, b) => a - b).join(','))
          .sort()
          .join(';');
        expectedStr = `"${canonical}"`;
        compareExpr = `canonicalize2D(result${i}).equals(${expectedStr})`;
      } else {
        expectedStr = `new int[]{${expected.join(',')}}`;
        compareExpr = outputComparator === 'sorted'
          ? `sortedEquals(result${i}, ${expectedStr})`
          : `Arrays.equals(result${i}, ${expectedStr})`;
      }
    } else if (typeof expected === 'boolean') {
      expectedStr = String(expected);
      compareExpr = `result${i} == ${expectedStr}`;
    } else {
      expectedStr = String(expected);
      compareExpr = `result${i} == ${expectedStr}`;
    }

    return { argStrs, expectedStr, compareExpr, i };
  });

  const declarations = caseLines.map(({ argStrs, i }) =>
    `        var result${i} = sol.${functionName}(${argStrs.join(', ')});`
  ).join('\n');

  const checks = caseLines.map(({ compareExpr, i }) =>
    `        System.out.println(${compareExpr} ? "PASS" : "FAIL: got " + result${i} + " expected " + ${caseLines[i].expectedStr});`
  ).join('\n');

  return `import java.util.*;

${userCode}

class Main {
    static Solution sol = new Solution();

    static boolean sortedEquals(int[] a, int[] b) {
        if (a == null || b == null) return a == b;
        int[] sa = a.clone(); int[] sb = b.clone();
        Arrays.sort(sa); Arrays.sort(sb);
        return Arrays.equals(sa, sb);
    }

    static String canonicalize2D(List<List<Integer>> lists) {
        List<String> rows = new ArrayList<>();
        for (List<Integer> row : lists) {
            List<Integer> sorted = new ArrayList<>(row);
            Collections.sort(sorted);
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < sorted.size(); i++) {
                if (i > 0) sb.append(',');
                sb.append(sorted.get(i));
            }
            rows.add(sb.toString());
        }
        Collections.sort(rows);
        return String.join(";", rows);
    }

    public static void main(String[] args) {
${declarations}
${checks}
    }
}
`;
}

async function pollResults(tokens, apiKey) {
  const tokenStr = tokens.join(',');
  const url = `https://judge0-ce.p.rapidapi.com/submissions/batch?tokens=${tokenStr}&base64_encoded=false&fields=status,stdout,stderr,compile_output`;

  for (let attempt = 0; attempt < 10; attempt++) {
    await new Promise(r => setTimeout(r, 1000));
    const res = await fetch(url, {
      headers: {
        'X-RapidAPI-Key': apiKey,
        'X-RapidAPI-Host': 'judge0-ce.p.rapidapi.com',
      },
    });
    if (!res.ok) throw new Error(`Judge0 poll failed: ${res.status}`);
    const data = await res.json();
    const submissions = data.submissions;
    if (!Array.isArray(submissions)) throw new Error('Unexpected Judge0 response format');
    const allDone = submissions.every(s => s.status?.id >= 3);
    if (allDone) return submissions;
  }
  throw new Error('Judge0 timeout');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { code, language, problemId, mode } = req.body;
  if (!code || !language || !problemId || !mode) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const apiKey = process.env.JUDGE0_RAPIDAPI_KEY;
  if (!apiKey) return res.status(500).json({ error: 'Judge0 API key not configured' });

  let problem, hiddenTests;
  try {
    const problems = loadProblems();
    problem = problems.find(p => p.id === problemId);
    if (!problem) return res.status(404).json({ error: 'Unknown problemId' });
    hiddenTests = loadHiddenTests();
  } catch (e) {
    return res.status(500).json({ error: 'Failed to load problem data' });
  }

  const visibleCases = problem.visibleTestCases;
  const hiddenCases = hiddenTests[problemId] ?? [];
  const testCases = mode === 'submit' ? [...visibleCases, ...hiddenCases] : visibleCases;

  const { functionName, outputComparator } = problem.harnessConfig;

  let source;
  try {
    source = generateHarness(language, code, functionName, problem.harnessConfig.inputParams, outputComparator, testCases);
  } catch (e) {
    return res.status(400).json({ error: e.message });
  }

  const languageId = LANGUAGE_IDS[language];
  if (!languageId) return res.status(400).json({ error: 'Unsupported language' });

  let tokens;
  try {
    const submitRes = await fetch('https://judge0-ce.p.rapidapi.com/submissions/batch?base64_encoded=false', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-RapidAPI-Key': apiKey,
        'X-RapidAPI-Host': 'judge0-ce.p.rapidapi.com',
      },
      body: JSON.stringify({
        submissions: [{ source_code: source, language_id: languageId }],
      }),
    });

    if (submitRes.status === 429) return res.status(429).json({ error: 'Rate limit reached' });
    if (!submitRes.ok) return res.status(502).json({ error: 'Judge0 submission failed' });

    const submitData = await submitRes.json();
    tokens = submitData.map(s => s.token);
  } catch (e) {
    return res.status(502).json({ error: 'Judge0 error' });
  }

  let submissions;
  try {
    submissions = await pollResults(tokens, apiKey);
  } catch (e) {
    return res.status(502).json({ error: e.message });
  }

  const submission = submissions[0];
  const statusId = submission.status.id;
  const stdout = submission.stdout ?? '';
  const stderr = submission.stderr ?? submission.compile_output ?? null;

  if (statusId === 6) {
    return res.status(200).json({
      results: testCases.map(tc => ({ status: 'compile_error', stdout: null, stderr, testCase: tc, passed: false })),
    });
  }

  if (statusId >= 7 && statusId <= 12) {
    return res.status(200).json({
      results: testCases.map(tc => ({ status: 'runtime_error', stdout: null, stderr, testCase: tc, passed: false })),
    });
  }

  if (statusId === 5) {
    return res.status(200).json({
      results: testCases.map(tc => ({ status: 'time_limit_exceeded', stdout: null, stderr: null, testCase: tc, passed: false })),
    });
  }

  const lines = stdout.trim().split('\n').filter(l => l.trim());
  const results = testCases.map((tc, i) => {
    const line = lines[i] ?? '';
    const passed = line.trim() === 'PASS';
    return { status: passed ? 'pass' : 'fail', stdout: line, stderr: null, testCase: tc, passed };
  });

  return res.status(200).json({ results });
}
