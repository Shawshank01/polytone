import { DEFAULT_CONFIG, type Config } from '../config';
import { crossOriginRequest, requireText } from './http';

interface CohereResponse {
  message?: { content?: string | { type: string; text?: string }[] };
  finish_reason?: string;
}

export async function testConnection(cfg: Config) {
  const apiKey = cfg.cohereApiKey.trim();
  if (!apiKey) throw new Error("Use the 'Enter API key' button in Settings to add your Cohere API Key first");
  const model = cfg.cohereModel.trim() || DEFAULT_CONFIG.cohereModel;
  const data = await crossOriginRequest<{ endpoints?: string[] }>('GET', `https://api.cohere.com/v1/models/${encodeURIComponent(model)}`, {
    Authorization: `Bearer ${apiKey}`
  });
  if (!Array.isArray(data?.endpoints) || !data.endpoints.includes('chat')) {
    throw new Error(`Model "${model}" does not support Chat`);
  }
  return `Model "${model}" supports Chat.`;
}

export async function rewrite(systemPrompt: string, userText: string, cfg: Config) {
  if (!cfg.cohereApiKey.trim()) {
    throw new Error("Use the 'Enter API key' button in Settings to add your Cohere API Key first");
  }
  const url = 'https://api.cohere.com/v2/chat';
  const headers = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${cfg.cohereApiKey.trim()}`
  };
  const body = {
    model: cfg.cohereModel.trim() || DEFAULT_CONFIG.cohereModel,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userText }
    ]
  };

  const data = await crossOriginRequest<CohereResponse>('POST', url, headers, body, 'polish');
  const contentBlocks = data?.message?.content;
  const result = Array.isArray(contentBlocks)
    ? contentBlocks
      .filter((block) => block?.type === 'text' && typeof block.text === 'string')
      .map((block) => block.text)
      .join('')
    : typeof contentBlocks === 'string'
      ? contentBlocks
      : '';
  return requireText(result, 'Cohere', data?.finish_reason, ['COMPLETE', 'complete']);
}
