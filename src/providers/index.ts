import type { Config } from '../config';
import * as cohere from './cohere';
import * as google from './google';
import * as openai from './openai';

const providers = { cohere, gemini: google, vertex: google, openai };

export function testProviderConnection(cfg: Config) {
  return providers[cfg.provider].testConnection(cfg);
}

export function callProviderAPI(systemPrompt: string, userText: string, cfg: Config) {
  return providers[cfg.provider].rewrite(systemPrompt, userText, cfg);
}
