import { GoogleGenAI } from '@google/genai';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { messages, context } = req.body;
  if (!messages || messages.length === 0) {
    return res.status(400).json({ error: 'No messages provided' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'Gemini API key not configured' });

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

You ONLY answer questions about:
- This specific coding problem and solution
- The candidate's performance and how to improve
- Algorithms, data structures, complexity relevant to this problem
- Interview techniques and communication

If the user asks about anything unrelated to this interview session or software engineering, respond with exactly: "I can only help with questions about your interview session and coding performance."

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
    const blocked = reply === 'I can only help with questions about your interview session and coding performance.';
    return res.status(200).json({ reply, blocked });
  } catch (e) {
    console.error('Gemini chat error:', e);
    return res.status(502).json({ error: 'Chat failed' });
  }
}
