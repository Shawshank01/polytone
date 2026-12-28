import type { Config } from '../config';
import { HttpError } from './http';
import * as cohere from './cohere';
import * as google from './google';
import * as openai from './openai';

const providers = { cohere, gemini: google, vertex: google, openai };

export function testProviderConnection(cfg: Config) {
  return providers[cfg.provider].testConnection(cfg);
}

export async function callProviderAPI(
  systemPrompt: string, userText: string, cfg: Config, beforeRetry?: (attempt: number) => Promise<void>
) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await providers[cfg.provider].rewrite(systemPrompt, userText, cfg);
    } catch (error) {
      // A local timeout can leave generation running. Only retry explicit server failures.
      if (attempt >= 2 || !(error instanceof HttpError) || ![500, 502, 503, 504].includes(error.status)) {
        throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 1000 * 2 ** attempt));
      await beforeRetry?.(attempt + 1);
    }
  }
}
