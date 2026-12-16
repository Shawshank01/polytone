export async function crossOriginRequest<T>(method: 'GET' | 'POST', url: string, headers: Record<string, string>, body?: unknown): Promise<T> {
  const payload = body === undefined ? undefined : JSON.stringify(body);
  if (typeof GM !== 'undefined' && typeof GM.xmlHttpRequest === 'function') {
    const res = await new Promise<GMResponse>((resolve, reject) => {
      GM.xmlHttpRequest({
        method,
        url,
        headers,
        ...(payload === undefined ? {} : { data: payload }),
        responseType: 'text',
        timeout: 30000,
        onerror: () => reject(new Error('Network request failed')),
        ontimeout: () => reject(new Error('API request timed out (30s)')),
        onabort: () => reject(new Error('API request was canceled'))
      }).then(resolve, reject);
    });
    return parseResponse(res.status, res.responseText) as T;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const res = await fetch(url, {
      method,
      headers,
      body: payload,
      signal: controller.signal
    });
    return parseResponse(res.status, await res.text()) as T;
  } catch (err) {
    if (controller.signal.aborted) throw new Error('API request timed out (30s)');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function parseResponse(status: number, body: string): unknown {
  if (status < 200 || status >= 300) {
    throw Object.assign(new Error(`HTTP ${status}: ${(body || '').slice(0, 200)}`), { status });
  }
  try {
    return JSON.parse(body);
  } catch {
    throw new Error('API returned invalid JSON');
  }
}

export function requireText(result: unknown, provider: string, truncated: boolean) {
  if (truncated) throw new Error(`${provider} response was cut off`);
  if (typeof result !== 'string' || !result.trim()) {
    throw new Error(`${provider} did not return valid text`);
  }
  return result.trim();
}
