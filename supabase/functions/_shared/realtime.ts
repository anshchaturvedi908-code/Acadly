import { getSupabaseEnv } from './env.ts';

/**
 * Sends a server-authored Supabase Realtime Broadcast message.
 * Keeps sensitive metadata (e.g., vote initiators) strictly out of client payloads.
 */
export async function broadcastRealtimeEvent(
  topic: string,
  event: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const env = getSupabaseEnv();

  try {
    const response = await fetch(`${env.supabaseUrl}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: env.supabaseServiceRoleKey,
        Authorization: `Bearer ${env.supabaseServiceRoleKey}`,
      },
      body: JSON.stringify({
        messages: [
          {
            topic,
            event,
            payload,
            private: false,
          },
        ],
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!response.ok) {
      const errText = await response.text();
      console.error('[realtime] broadcast failed:', response.status, errText);
    }
  } catch (err) {
    console.error(
      '[realtime] broadcast exception:',
      err instanceof Error ? err.message : 'unknown',
    );
  }
}
