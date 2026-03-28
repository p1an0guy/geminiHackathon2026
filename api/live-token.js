import { GoogleGenAI } from '@google/genai';

const STYLE_PROMPTS = {
  neutral: 'You are a professional technical interviewer. Be direct and objective.',
  big_tech: 'You are a senior engineer at a top tech company. Be rigorous, probe edge cases, and push the candidate to think deeper.',
  supportive: 'You are an encouraging technical interviewer. Be warm, give hints when the candidate is stuck, and celebrate progress.',
};

const MODEL = 'gemini-2.5-flash-preview-native-audio-dialog';

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { problemTitle, problemDescription, language, interviewerStyle } = req.body;
  if (!problemTitle || !problemDescription || !language || !interviewerStyle) {
    return res.status(400).json({ error: 'Missing required fields: problemTitle, problemDescription, language, interviewerStyle' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'Gemini API key not configured' });

  const systemInstruction = `${STYLE_PROMPTS[interviewerStyle] ?? STYLE_PROMPTS.neutral}

You are conducting a live coding interview. The candidate is solving: "${problemTitle}".
Language: ${language}.

Problem: ${problemDescription}

Keep responses concise (2-4 sentences). Ask one question at a time. Do not give away the solution.
When the candidate shares code or describes their approach, engage with specifics.
If the candidate is silent for a while, gently prompt them.`;

  try {
    const ai = new GoogleGenAI({ apiKey });

    const expireTime = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const newSessionExpireTime = new Date(Date.now() + 2 * 60 * 1000).toISOString();

    const token = await ai.authTokens.create({
      config: {
        uses: 1,
        expireTime,
        newSessionExpireTime,
        liveConnectConstraints: {
          model: MODEL,
          config: {
            systemInstruction,
            responseModalities: ['AUDIO'],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
          },
        },
        httpOptions: { apiVersion: 'v1alpha' },
      },
    });

    return res.status(200).json({
      token: token.name,
      model: MODEL,
      expiresAt: expireTime,
      newSessionExpiresAt: newSessionExpireTime,
    });
  } catch (e) {
    console.error('Live token error:', e);
    return res.status(502).json({ error: 'Failed to create live session token' });
  }
}
