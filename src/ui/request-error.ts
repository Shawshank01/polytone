import type { Config } from '../config';
import { HttpError, connectionMessage } from '../providers/http';

export function requestErrorMessage(error: unknown, provider: Config['provider'], action: 'polish' | 'test') {
  if (!(error instanceof HttpError)) {
    return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
  }

  const service = { gemini: 'Gemini', vertex: 'Vertex AI', cohere: 'Cohere', openai: 'The AI service' }[provider];
  const checkModel = provider === 'openai'
    ? 'Check the base URL and model name in Settings.'
    : 'Check the model name in Settings.';
  switch (error.status) {
    case 0:
      return connectionMessage;
    case 401:
      return `${service} couldn’t verify your API key. Check the key in Settings.`;
    case 402:
      return `${service} requires payment. Check your account balance and billing details.`;
    case 403:
      return `${service} denied access. Check that your API key can use this model.`;
    case 404:
      return `${service} couldn’t find the requested model or address. ${checkModel}`;
    case 408:
      return `${service} reported a request timeout (408). Try again in a minute.`;
    case 413:
      if (action === 'polish') return 'The request was too large. Try polishing a shorter draft.';
      return 'The request was too large. Check the model name in Settings.';
    case 429:
      return `${service} is limiting requests. Try again later or check your account limits.`;
    case 500:
    case 502:
    case 503:
    case 504: {
      const reason = {
        500: 'reported an internal error',
        502: 'returned a bad gateway error',
        503: 'is temporarily unavailable',
        504: 'reported a gateway timeout'
      }[error.status];
      return `${service} ${reason} (${error.status}). ` + (action === 'polish'
        ? 'Your draft is unchanged. Try Polish again in a minute.'
        : 'Try testing again in a minute.');
    }
    case 400:
    case 422:
      return `${service} couldn’t process the request. ${checkModel}`;
    default:
      return `${service} couldn’t complete the request. Try again later.`;
  }
}
