import { DEFAULT_CONFIG, type Config } from '../config';
import { crossOriginRequest, requireText } from './http';

interface GoogleResponse {
  candidates?: {
    content?: { parts?: { thought?: boolean; text?: string }[] };
    finishReason?: string;
  }[];
}

function googleRequestConfig(cfg: Config) {
  const useVertex = cfg.provider === 'vertex';
  const providerName = useVertex ? 'Vertex AI / Cloud Agent Platform' : 'Gemini';
  const apiKey = (useVertex ? cfg.vertexApiKey : cfg.geminiApiKey).trim();
  if (!apiKey) {
    throw new Error(`Use the 'Enter API key' button in Settings to add your ${providerName} API Key first`);
  }
  const modelName = useVertex
    ? cfg.vertexModel.trim() || DEFAULT_CONFIG.vertexModel
    : cfg.geminiModel.trim() || DEFAULT_CONFIG.geminiModel;
  const model = encodeURIComponent(modelName.replace(/^(?:publishers\/google\/)?models\//, ''));
  const modelUrl = useVertex
    ? `https://aiplatform.googleapis.com/v1/publishers/google/models/${model}`
    : `https://generativelanguage.googleapis.com/v1beta/models/${model}`;
  return { modelUrl, headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey }, providerName };
}

export async function testConnection(cfg: Config) {
  const { modelUrl, headers } = googleRequestConfig(cfg);
  if (cfg.provider === 'gemini') {
    const data = await crossOriginRequest<{ name?: string; displayName?: string }>('GET', modelUrl, headers);
    if (!data?.name && !data?.displayName) throw new Error('Gemini couldn’t confirm this model. Check the model name and try again.');
    return `Model available: ${data.displayName || data.name}.`;
  }
  const data = await crossOriginRequest<{ totalTokens?: number }>('POST', `${modelUrl}:countTokens`, headers, {
    contents: [{ role: 'user', parts: [{ text: 'Connection test' }] }]
  });
  if (!Number.isInteger(data?.totalTokens)) throw new Error('Vertex AI couldn’t confirm this model. Check the model name and try again.');
  return 'Vertex AI connection verified.';
}

export async function rewrite(systemPrompt: string, userText: string, cfg: Config) {
  const { modelUrl, headers, providerName } = googleRequestConfig(cfg);
  const url = `${modelUrl}:generateContent`;
  const body = {
    systemInstruction: {
      parts: [{ text: systemPrompt }]
    },
    contents: [
      {
        role: 'user',
        parts: [{ text: userText }]
      }
    ]
  };

  const data = await crossOriginRequest<GoogleResponse>('POST', url, headers, body, 'polish');
  const candidate = data?.candidates?.[0];
  const parts = candidate?.content?.parts;
  const result = Array.isArray(parts)
    ? parts.filter((part) => !part?.thought && typeof part?.text === 'string').map((part) => part.text).join('')
    : '';
  return requireText(result, providerName, candidate?.finishReason, ['STOP']);
}
