import { GoogleGenAI, Type } from '@google/genai';

const FEEDBACK_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    correctness: { type: Type.NUMBER },
    time_complexity: { type: Type.NUMBER },
    space_complexity: { type: Type.NUMBER },
    code_quality: { type: Type.NUMBER },
    communication: { type: Type.NUMBER },
    problem_solving_approach: { type: Type.NUMBER },
    overall_score: { type: Type.NUMBER },
    big_o_analysis: { type: Type.STRING },
    best_part_quote: { type: Type.STRING },
    best_part_explanation: { type: Type.STRING },
    worst_part_quote: { type: Type.STRING },
    worst_part_explanation: { type: Type.STRING },
    what_went_well: { type: Type.STRING },
    needs_improvement: { type: Type.STRING },
    summary: { type: Type.STRING },
    confidence_score: { type: Type.NUMBER },
  },
  required: [
    'correctness', 'time_complexity', 'space_complexity', 'code_quality',
    'communication', 'problem_solving_approach', 'overall_score',
    'big_o_analysis', 'best_part_quote', 'best_part_explanation',
    'worst_part_quote', 'worst_part_explanation', 'what_went_well',
    'needs_improvement', 'summary', 'confidence_score',
  ],
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { problemTitle, problemDescription, language, finalCode, transcript, executionResults } = req.body;
  if (!problemTitle || !problemDescription || !language || !finalCode) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'Gemini API key not configured' });

  const passCount = (executionResults ?? []).filter(r => r.passed).length;
  const totalCount = (executionResults ?? []).length;

  const prompt = `You are evaluating a technical coding interview. Score each category 0-100.

Problem: ${problemTitle}
${problemDescription}

Language: ${language}

Final code:
\`\`\`${language}
${finalCode}
\`\`\`

Test results: ${passCount}/${totalCount} passed

Transcript:
${(transcript ?? []).map(t => `${t.role}: ${t.text}`).join('\n')}

Provide detailed, honest feedback. For quotes, use actual text from the code or transcript.`;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const result = await ai.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: [{ parts: [{ text: prompt }] }],
      config: {
        responseMimeType: 'application/json',
        responseSchema: FEEDBACK_SCHEMA,
      },
    });

    let feedback;
    try {
      feedback = JSON.parse(result.text ?? '');
    } catch {
      return res.status(502).json({ error: 'Invalid JSON from Gemini' });
    }

    return res.status(200).json(feedback);
  } catch (e) {
    console.error('Gemini feedback error:', e);
    return res.status(502).json({ error: 'Feedback generation failed' });
  }
}
