import { GoogleGenAI } from '@google/genai';

export const config = { api: { bodyParser: false } };

async function parseMultipart(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks);
      const contentType = req.headers['content-type'] ?? '';
      const boundaryMatch = contentType.match(/boundary=(.+)$/);
      if (!boundaryMatch) return reject(new Error('No boundary'));
      const boundary = '--' + boundaryMatch[1];
      const parts = body.toString('binary').split(boundary);
      const audioPart = parts.find(p => p.includes('name="audio"'));
      if (!audioPart) return reject(new Error('No audio field'));
      const dataStart = audioPart.indexOf('\r\n\r\n') + 4;
      const dataEnd = audioPart.lastIndexOf('\r\n');
      const audioData = Buffer.from(audioPart.slice(dataStart, dataEnd), 'binary');
      const mimeMatch = audioPart.match(/Content-Type: ([^\r\n]+)/);
      const mimeType = mimeMatch ? mimeMatch[1].trim() : 'audio/webm';
      resolve({ audioData, mimeType });
    });
    req.on('error', reject);
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'Gemini API key not configured' });

  let audioData, mimeType;
  try {
    ({ audioData, mimeType } = await parseMultipart(req));
  } catch {
    return res.status(400).json({ error: 'Missing or invalid audio field' });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const result = await ai.models.generateContent({
      model: 'gemini-2.0-flash',
      contents: [{
        parts: [
          { text: 'Transcribe this audio exactly. Return only the transcript text, nothing else.' },
          { inlineData: { mimeType, data: audioData.toString('base64') } },
        ],
      }],
    });
    const transcript = result.text?.trim() ?? '';
    return res.status(200).json({ transcript });
  } catch (e) {
    console.error('Gemini STT error:', e);
    return res.status(502).json({ error: 'Transcription failed' });
  }
}
