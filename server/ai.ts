import { GoogleGenAI } from '@google/genai';

const MODEL_NAME = 'gemini-helium';

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && key.trim().length > 0 && key !== 'MY_GEMINI_API_KEY');
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

export async function generateStructuredJson<T>(
  systemInstruction: string,
  userPrompt: string,
  schema: Record<string, unknown>
): Promise<T> {
  const ai = getClient();
  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    system_instruction: systemInstruction,
    input: userPrompt,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema,
    },
  });

  const raw = interaction.output_text?.trim();
  if (!raw) {
    throw new Error('Model returned an empty response.');
  }
  return JSON.parse(raw) as T;
}

export async function generateText(
  systemInstruction: string,
  userPrompt: string
): Promise<string> {
  const ai = getClient();
  const interaction = await ai.interactions.create({
    model: MODEL_NAME,
    system_instruction: systemInstruction,
    input: userPrompt,
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('Model returned an empty text response.');
  }
  return text;
}
