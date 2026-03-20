import { GoogleGenAI } from '@google/genai';

const VOICE_BY_STYLE = {
  neutral: 'Charon',
  big_tech: 'Kore',
  supportive: 'Aoede',
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const { text, style } = req.body;
  if (!text) return res.status(400).json({ error: 'Missing text' });

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'Gemini API key not configured' });

  const voice = VOICE_BY_STYLE[style] ?? VOICE_BY_STYLE.neutral;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const result = await ai.models.generateContent({
      model: 'gemini-2.5-flash-preview-tts',
      contents: [{ parts: [{ text }] }],
      config: {
        responseModalities: ['AUDIO'],
        speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
      },
    });

    const audioData = result.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!audioData) return res.status(502).json({ error: 'No audio returned' });

    const audioBuffer = Buffer.from(audioData, 'base64');
    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Length', audioBuffer.length);
    return res.status(200).send(audioBuffer);
  } catch (e) {
    console.error('Gemini TTS error:', e);
    return res.status(502).json({ error: 'TTS failed' });
  }
}
