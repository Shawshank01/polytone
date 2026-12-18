export async function crossOriginRequest<T>(method: 'GET' | 'POST', url: string, headers: Record<string, string>, body?: unknown): Promise<T> {
  const payload = body === undefined ? undefined : JSON.stringify(body);
  if (typeof GM !== 'undefined' && typeof GM.xmlHttpRequest === 'function') {
    const res = await new Promise<GMResponse>((resolve, reject) => {
      const failed = () => reject(new Error('Network request failed'));
      try {
        GM.xmlHttpRequest({
          method,
          anonymous: true,
          redirect: 'error',
          url,
          headers,
          ...(payload === undefined ? {} : { data: payload }),
          responseType: 'text',
          timeout: 30000,
          onerror: failed,
          ontimeout: () => reject(new Error('API request timed out (30s)')),
          onabort: () => reject(new Error('API request was canceled'))
        }).then(resolve, failed);
      } catch {
        failed();
      }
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
      redirect: 'error',
      credentials: 'omit',
      signal: controller.signal
    });
    return parseResponse(res.status, await res.text()) as T;
  } catch (err) {
    if (controller.signal.aborted) throw new Error('API request timed out (30s)');
    if (err instanceof Error && 'status' in err) throw err;
    throw new Error('Network request failed or invalid response');
  } finally {
    clearTimeout(timer);
  }
}

function parseResponse(status: number, body: string): unknown {
  if (status < 200 || status >= 300) {
    throw Object.assign(new Error(`HTTP ${status}`), { status });
  }
  try {
    return JSON.parse(body);
  } catch {
    throw new Error('API returned invalid JSON');
  }
}

export function requireText(result: unknown, provider: string, reason: string | undefined, success: string[]) {
  // Some compatible servers omit finish reasons. Reject any explicit non-success.
  if (reason !== undefined && !success.includes(reason)) {
    if (['length', 'MAX_TOKENS', 'max_tokens'].includes(reason)) throw new Error(`${provider} response was cut off`);
    throw new Error(`${provider} did not complete the rewrite`);
  }
  if (typeof result !== 'string' || !result.trim()) {
    throw new Error(`${provider} did not return valid text`);
  }
  return result.trim();
}
