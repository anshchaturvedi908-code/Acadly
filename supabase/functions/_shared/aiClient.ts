import { getAiEnv } from './env.ts';

const TRANSIENT_STATUSES = new Set([404, 429, 500, 502, 503, 504]);
const GOOGLE_FALLBACK_MODELS = [
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
] as const;

/**
 * Calls the configured OpenAI-compatible AI endpoint with bounded timeout and
 * automatic fallback across current Gemini models during transient demand spikes
 * (HTTP 429/503) or deprecated model 404s.
 */
export async function fetchAiChatCompletion(
  payload: Omit<Record<string, unknown>, 'model'>,
  timeoutMs = 30_000,
): Promise<Response> {
  const aiEnv = getAiEnv();
  const isGoogleEndpoint = aiEnv.aiProviderBaseUrl.includes('googleapis.com');
  const candidateModels = Array.from(
    new Set([
      aiEnv.aiModelName,
      ...(isGoogleEndpoint ? GOOGLE_FALLBACK_MODELS : []),
    ]),
  );

  const deadlineMs = Date.now() + timeoutMs;
  let lastResponse: Response | null = null;
  let lastError: unknown = null;

  for (let i = 0; i < candidateModels.length; i += 1) {
    const model = candidateModels[i];
    const remainingMs = deadlineMs - Date.now();
    if (remainingMs <= 500) {
      break;
    }

    try {
      const response = await fetch(`${aiEnv.aiProviderBaseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${aiEnv.aiProviderApiKey}`,
        },
        body: JSON.stringify({ ...payload, model }),
        signal: AbortSignal.timeout(remainingMs),
      });

      if (response.ok || !TRANSIENT_STATUSES.has(response.status)) {
        return response;
      }
      lastResponse = response;
    } catch (err) {
      lastError = err;
    }
  }

  if (lastResponse) {
    return lastResponse;
  }
  throw lastError instanceof Error ? lastError : new Error('AI request failed');
}
