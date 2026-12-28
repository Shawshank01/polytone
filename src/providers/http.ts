export class HttpError extends Error {
  constructor(readonly status: number) {
    super(`HTTP ${status}`);
  }
}

export const connectionMessage = 'Couldn’t reach the AI service. Check your connection and try again.';

export async function crossOriginRequest<T>(method: 'GET' | 'POST', url: string, headers: Record<string, string>, body?: unknown, action: 'test' | 'polish' = 'test'): Promise<T> {
  const timeout = action === 'polish' ? 90_000 : 30_000;
  const timeoutMessage = `Polytone stopped waiting after ${timeout / 1000} seconds. Try again in a minute.`;
  const payload = body === undefined ? undefined : JSON.stringify(body);
  if (typeof GM !== 'undefined' && typeof GM.xmlHttpRequest === 'function') {
    const res = await new Promise<GMResponse>((resolve, reject) => {
      const failed = () => reject(new Error(connectionMessage));
      try {
        GM.xmlHttpRequest({
          method,
          anonymous: true,
          redirect: 'error',
          url,
          headers,
          ...(payload === undefined ? {} : { data: payload }),
          responseType: 'text',
          timeout,
          onerror: failed,
          ontimeout: () => reject(new Error(timeoutMessage)),
          onabort: () => reject(new Error('The request was canceled. Try again when ready.'))
        }).then(resolve, failed);
      } catch {
        failed();
      }
    });
    return parseResponse(res.status, res.responseText) as T;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  let status: number;
  let text: string;
  try {
    const res = await fetch(url, {
      method,
      headers,
      body: payload,
      redirect: 'error',
      credentials: 'omit',
      signal: controller.signal
    });
    status = res.status;
    text = await res.text();
  } catch {
    throw new Error(controller.signal.aborted ? timeoutMessage : connectionMessage);
  } finally {
    clearTimeout(timer);
  }
  return parseResponse(status, text) as T;
}

function parseResponse(status: number, body: string): unknown {
  if (status < 200 || status >= 300) {
    throw new HttpError(status);
  }
  try {
    return JSON.parse(body);
  } catch {
    throw new Error('Polytone couldn’t read the reply. Try again or check the provider in Settings.');
  }
}

// Models sometimes mirror the request envelope despite the plain-text instruction.
function unwrapDraft(text: string) {
  const candidate = text.match(/^```(?:json)?([\s\S]*)```$/i)?.[1].trim() ?? text;
  if (!candidate.startsWith('{') || !candidate.endsWith('}')) return text;

  let value;
  try {
    value = JSON.parse(candidate);
  } catch {
    return text;
  }
  if (typeof value.draft === 'string' &&
      Object.keys(value).every(key => key === 'draft' || key === 'targetLanguage') &&
      (value.targetLanguage === undefined || typeof value.targetLanguage === 'string')) {
    return value.draft.trim();
  }
  return text;
}

export function requireText(result: unknown, provider: string, reason: string | undefined, success: string[]) {
  // Some compatible servers omit finish reasons. Reject any explicit non-success.
  if (reason !== undefined && !success.includes(reason)) {
    if (['length', 'MAX_TOKENS', 'max_tokens'].includes(reason)) throw new Error(`${provider} response was cut off. Try polishing a shorter draft.`);
    throw new Error(`${provider} did not complete the rewrite. Try rephrasing your draft.`);
  }
  const text = typeof result === 'string' ? unwrapDraft(result.trim()) : '';
  if (!text) {
    throw new Error(`${provider} did not return usable text. Try again or choose another model.`);
  }
  return text;
}
