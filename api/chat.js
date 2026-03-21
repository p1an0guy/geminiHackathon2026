import { GoogleGenAI } from '@google/genai';

const IN_SCOPE = [
  // problem/solution
  /\b(problem|solution|solve|algorithm|approach|implement|code|function|method|class|variable|loop|recursion|iteration)\b/i,
  // data structures & complexity
  /\b(array|string|hash|map|set|stack|queue|tree|graph|heap|pointer|index|node|edge|vertex|matrix)\b/i,
  /\b(time|space|complexity|big.?o|o\(|runtime|memory|efficient|optimal)\b/i,
  // interview/performance
  /\b(interview|performance|score|feedback|improve|better|mistake|wrong|correct|pass|fail|test|case)\b/i,
  // transcript/feedback categories
  /\b(communication|correctness|quality|approach|transcript|what.went.well|needs.improvement|summary)\b/i,
];

const OUT_OF_SCOPE = [
  /\b(weather|recipe|cook|food|sport|movie|music|celebrity|politics|news|stock|crypto|relationship|health|medical|legal)\b/i,
];

const BLOCKED_REPLY = "I can only help with questions about your interview session and coding performance.";

function classify(text) {
  const lower = text.toLowerCase();
  if (OUT_OF_SCOPE.some(r => r.test(lower))) return 'block';
  if (IN_SCOPE.some(r => r.test(lower))) return 'allow';
  return 'ambiguous';
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { messages, context } = req.body;
  if (!messages || messages.length === 0) {
    return res.status(400).json({ error: 'No messages provided' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'Gemini API key not configured' });

  const lastUserMessage = [...messages].reverse().find(m => m.role === 'user')?.content ?? '';
  const verdict = classify(lastUserMessage);

  if (verdict === 'block') {
    return res.status(200).json({ reply: BLOCKED_REPLY, blocked: true });
  }

  const { problemTitle, finalCode, feedback, transcript } = context ?? {};

  const systemPrompt = `You are a coding interview coach reviewing a completed interview session.

Problem: ${problemTitle ?? 'Unknown'}

Candidate's final code:
\`\`\`
${finalCode ?? ''}
\`\`\`

Feedback scores: correctness=${feedback?.correctness ?? 'N/A'}, time_complexity=${feedback?.time_complexity ?? 'N/A'}, communication=${feedback?.communication ?? 'N/A'}

Summary: ${feedback?.summary ?? ''}

Transcript excerpt: ${(transcript ?? []).slice(-4).map(t => `${t.role}: ${t.text}`).join('\n')}

You ONLY answer questions about this interview session, the candidate's code and performance, and relevant algorithms/data structures. If the question is unrelated, respond with exactly: "${BLOCKED_REPLY}"

Be concise and actionable.`;

  const contents = messages.map(m => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: m.content }],
  }));

  try {
    const ai = new GoogleGenAI({ apiKey });
    const result = await ai.models.generateContent({
      model: 'gemini-2.0-flash',
      systemInstruction: systemPrompt,
      contents,
    });
    const reply = result.text?.trim() ?? '';
    const blocked = reply.toLowerCase().includes('i can only help with questions about your interview');
    return res.status(200).json({ reply, blocked });
  } catch (e) {
    console.error('Gemini chat error:', e);
    return res.status(502).json({ error: 'Chat failed' });
  }
}
