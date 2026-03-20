import { GoogleGenAI } from '@google/genai';

const STYLE_PROMPTS = {
  neutral: 'You are a professional technical interviewer. Be direct and objective.',
  big_tech: 'You are a senior engineer at a top tech company. Be rigorous, probe edge cases, and push the candidate to think deeper.',
  supportive: 'You are an encouraging technical interviewer. Be warm, give hints when the candidate is stuck, and celebrate progress.',
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { problemTitle, problemDescription, language, interviewerStyle, turns, currentCode } = req.body;
  if (!problemTitle || !problemDescription || !language || !interviewerStyle || !turns) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'Gemini API key not configured' });

  const systemPrompt = `${STYLE_PROMPTS[interviewerStyle] ?? STYLE_PROMPTS.neutral}

You are conducting a live coding interview. The candidate is solving: "${problemTitle}".
Language: ${language}.

Problem: ${problemDescription}

Keep responses concise (2-4 sentences). Ask one question at a time. Do not give away the solution.
Current candidate code:
\`\`\`${language}
${currentCode || '(no code yet)'}
\`\`\``;

  const contents = turns.map(t => ({
    role: t.role === 'interviewer' ? 'model' : 'user',
    parts: [{ text: t.text }],
  }));

  try {
    const ai = new GoogleGenAI({ apiKey });
    const result = await ai.models.generateContent({
      model: 'gemini-2.0-flash',
      systemInstruction: systemPrompt,
      contents,
    });
    return res.status(200).json({ reply: result.text?.trim() ?? '' });
  } catch (e) {
    console.error('Gemini interviewer error:', e);
    return res.status(502).json({ error: 'Interviewer failed' });
  }
}
