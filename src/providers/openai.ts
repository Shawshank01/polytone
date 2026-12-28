import { DEFAULT_CONFIG, type Config } from '../config';
import { crossOriginRequest, HttpError, requireText } from './http';

interface OpenAIResponse {
  choices?: { message?: { content?: string }; finish_reason?: string }[];
}

export function parseBaseUrl(value: string) {
  let url;
  try {
    url = new URL(value.trim() || DEFAULT_CONFIG.openaiBaseUrl);
  } catch {
    throw new Error('Please enter a full HTTP or HTTPS API Base URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Please enter a full HTTP or HTTPS API Base URL');
  }
  const local = /^(localhost|127(?:\.\d+){3}|\[::1\])$/.test(url.hostname);
  if (url.protocol === 'http:' && !local) throw new Error('Remote API servers require HTTPS.');
  if (url.username || url.password || url.search || url.hash) {
    throw new Error('Use a base URL without credentials, query parameters or fragments.');
  }
  return url;
}

function openaiRequestConfig(cfg: Config) {
  const url = parseBaseUrl(cfg.openaiBaseUrl);
  const apiKey = cfg.openaiApiKey.trim();
  if (url.hostname === 'api.openai.com' && !apiKey) {
    throw new Error("Use the 'Enter API key' button in Settings to add your OpenAI API Key first");
  }
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
  const model = cfg.openaiModel.trim() || DEFAULT_CONFIG.openaiModel;
  url.pathname = url.pathname.replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
  return { url, headers, model };
}

export async function testConnection(cfg: Config) {
  const { url, headers, model } = openaiRequestConfig(cfg);
  url.pathname = url.pathname.replace(/\/$/, '') + '/models';
  let data;
  try {
    data = await crossOriginRequest<{ data?: { id: string }[] }>('GET', url.href, headers);
  } catch (error) {
    if (!(error instanceof HttpError) || error.status !== 404) throw error;
    return `Server reachable. It does not list models, so "${model}" could not be verified.`;
  }
  if (!Array.isArray(data?.data)) throw new Error('Couldn’t load the model list. Check the base URL and try again.');
  if (!data.data.some((entry) => entry?.id === model)) {
    throw new Error(`Model "${model}" is not listed by the server. Check the model name.`);
  }
  return `Model available: ${model}.`;
}

export async function rewrite(systemPrompt: string, userText: string, cfg: Config) {
  const { url, headers, model } = openaiRequestConfig(cfg);
  url.pathname = url.pathname.replace(/\/$/, '') + '/chat/completions';
  const body = {
    model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: userText }
    ]
  };

  const data = await crossOriginRequest<OpenAIResponse>('POST', url.href, headers, body, 'polish');
  const choice = data?.choices?.[0];
  return requireText(choice?.message?.content, 'OpenAI-compatible API', choice?.finish_reason, ['stop']);
}
