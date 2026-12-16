import { getLiveKitEnv } from './env.ts';

const encoder = new TextEncoder();

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

async function signJwtHs256(
  payload: Record<string, unknown>,
  secret: string,
): Promise<string> {
  const header = { alg: 'HS256', typ: 'JWT' };
  const encodedHeader = base64UrlEncode(encoder.encode(JSON.stringify(header)));
  const encodedPayload = base64UrlEncode(encoder.encode(JSON.stringify(payload)));
  const signingInput = `${encodedHeader}.${encodedPayload}`;

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const signature = await crypto.subtle.sign(
    'HMAC',
    cryptoKey,
    encoder.encode(signingInput),
  );

  return `${signingInput}.${base64UrlEncode(new Uint8Array(signature))}`;
}

export interface LiveKitTokenParams {
  roomName: string;
  identity: string;
  displayName: string;
  avatarUrl: string | null;
  ttlSeconds?: number;
}

function sanitizeHttpsAvatarUrl(raw: string | null): string | null {
  if (!raw) {
    return null;
  }
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
      return null;
    }
    const serialized = parsed.toString();
    return serialized.length <= 500 ? serialized : null;
  } catch {
    return null;
  }
}

/**
 * Mints a short-lived LiveKit participant token strictly on the backend.
 * Metadata carries ONLY validated HTTPS `avatarUrl`; display name is set via `name`.
 */
export async function createLiveKitParticipantToken(
  params: LiveKitTokenParams,
): Promise<string> {
  const env = getLiveKitEnv();
  const now = Math.floor(Date.now() / 1000);
  const ttl = Math.min(Math.max(30, Math.floor(params.ttlSeconds ?? 900)), 900);
  const safeAvatarUrl = sanitizeHttpsAvatarUrl(params.avatarUrl);

  const payload = {
    iss: env.livekitApiKey,
    sub: params.identity,
    nbf: now - 5,
    exp: now + ttl,
    jti: crypto.randomUUID(),
    name: params.displayName,
    metadata: JSON.stringify({
      avatarUrl: safeAvatarUrl,
    }),
    video: {
      roomJoin: true,
      room: params.roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true,
    },
  };

  return signJwtHs256(payload, env.livekitApiSecret);
}

/**
 * Immediately disconnects a kicked or departing participant via LiveKit
 * RoomService Twirp API, terminating their active WebRTC session.
 */
export async function removeLiveKitParticipant(
  roomName: string,
  identity: string,
): Promise<void> {
  const env = getLiveKitEnv();
  const now = Math.floor(Date.now() / 1000);

  const adminToken = await signJwtHs256(
    {
      iss: env.livekitApiKey,
      nbf: now - 5,
      exp: now + 60,
      video: {
        roomAdmin: true,
        room: roomName,
      },
    },
    env.livekitApiSecret,
  );

  const response = await fetch(
    `${env.livekitHttpUrl}/twirp/livekit.RoomService/RemoveParticipant`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        room: roomName,
        identity,
      }),
      signal: AbortSignal.timeout(8000),
    },
  );

  // 404 / not_found is harmless if the participant already disconnected
  if (!response.ok && response.status !== 404) {
    const text = await response.text();
    throw new Error(`LiveKit RemoveParticipant failed (${response.status}): ${text}`);
  }
}
