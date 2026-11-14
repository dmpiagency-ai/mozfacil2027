/**
 * Vercel Serverless Function: /api/turn-credentials
 *
 * Connects the existing TURN server configuration stored in Vercel Project Environment
 * Variables to the MozFácil WebRTC meeting engine at runtime.
 *
 * Security & Compatibility Guarantees:
 * 1. If short-lived credential generation is configured via METERED_SECRET_KEY + METERED_DOMAIN
 *    (or TURN_REST_API_URL + TURN_API_KEY), fetches temporary credentials server-side so
 *    long-lived secrets never leave the server.
 * 2. Otherwise reads server-side TURN variables (TURN_URL / TURN_URLS / TURN_SERVER / ICE_SERVERS,
 *    TURN_USERNAME, TURN_CREDENTIAL / TURN_PASSWORD) or the existing Vercel variables
 *    (VITE_TURN_URL, VITE_TURN_USERNAME, VITE_TURN_CREDENTIAL) from process.env.
 * 3. Splits comma/semicolon/whitespace-separated TURN URLs into valid individual RTCIceServer objects.
 * 4. Never logs private credentials or exposes raw environment dumps.
 */

const DEFAULT_STUN_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.relay.metered.ca:80' },
];

function parseTurnServerEntriesFromEnv(env) {
  const iceServers = [...DEFAULT_STUN_SERVERS];

  const rawIceJson = (env.ICE_SERVERS || env.VITE_ICE_SERVERS || '').trim();
  if (rawIceJson.startsWith('[')) {
    try {
      const parsed = JSON.parse(rawIceJson);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item.urls === 'string' && item.urls.trim()) {
            iceServers.push(item);
          } else if (item && Array.isArray(item.urls) && item.urls.length > 0) {
            iceServers.push(item);
          }
        }
      }
    } catch {
      // Ignore malformed JSON and continue to URL parsing
    }
  }

  const rawUrls = (
    env.TURN_URL ||
    env.TURN_URLS ||
    env.TURN_SERVER ||
    env.VITE_TURN_URL ||
    env.VITE_TURN_URLS ||
    env.VITE_TURN_SERVER ||
    ''
  ).trim();

  const username = (env.TURN_USERNAME || env.VITE_TURN_USERNAME || '').trim();
  const credential = (
    env.TURN_CREDENTIAL ||
    env.TURN_PASSWORD ||
    env.VITE_TURN_CREDENTIAL ||
    env.VITE_TURN_PASSWORD ||
    ''
  ).trim();

  if (rawUrls) {
    const individualUrls = rawUrls
      .split(/[,;\s]+/)
      .map((u) => u.trim())
      .filter((u) => /^(stun|stuns|turn|turns):/i.test(u));

    for (const singleUrl of individualUrls) {
      const isTurn = /^turns?:/i.test(singleUrl);
      const alreadyPresent = iceServers.some((s) => s.urls === singleUrl);
      if (alreadyPresent && !isTurn) continue;

      const entry = { urls: singleUrl };
      if (isTurn && username) {
        entry.username = username;
      }
      if (isTurn && credential) {
        entry.credential = credential;
      }
      iceServers.push(entry);
    }
  }

  const turnUrlCount = iceServers.filter((s) =>
    typeof s.urls === 'string' ? /^turns?:/i.test(s.urls) : false
  ).length;

  return {
    iceServers,
    diagnostics: {
      turnConfigured: turnUrlCount > 0,
      totalIceUrlCount: iceServers.length,
      turnUrlCount,
      hasCredentials: Boolean(username && credential),
      vercelEnv: env.VERCEL_ENV || env.NODE_ENV || 'production',
      credentialMode: turnUrlCount > 0 ? 'configured' : 'stun_only',
    },
  };
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');

  if (req.method && req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const env = process.env || {};

  // 1. Optional dynamic short-lived TURN credential fetch (Metered Secret Key API)
  const meteredDomain = (env.METERED_DOMAIN || env.METERED_APP_DOMAIN || '').trim();
  const meteredSecretKey = (
    env.METERED_TURN_CREDENTIAL_API_KEY ||
    env.METERED_SECRET_KEY ||
    env.TURN_API_KEY ||
    ''
  ).trim();

  if (meteredDomain && meteredSecretKey && typeof fetch === 'function') {
    try {
      const cleanDomain = meteredDomain.replace(/^https?:\/\//, '').replace(/\/+$/, '');
      const endpoint = `https://${cleanDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredSecretKey)}`;
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), 3500) : null;
      const response = await fetch(endpoint, {
        method: 'GET',
        headers: { Accept: 'application/json' },
        ...(controller ? { signal: controller.signal } : {}),
      });
      if (timer) clearTimeout(timer);
      if (response.ok) {
        const dynamicServers = await response.json();
        if (Array.isArray(dynamicServers) && dynamicServers.length > 0) {
          const merged = [...DEFAULT_STUN_SERVERS];
          for (const srv of dynamicServers) {
            if (!srv || !srv.urls) continue;
            const urls = Array.isArray(srv.urls) ? srv.urls : [srv.urls];
            const isDuplicateStun =
              urls.length === 1 &&
              typeof urls[0] === 'string' &&
              /^stuns?:/i.test(urls[0]) &&
              merged.some((m) => m.urls === urls[0]);
            if (!isDuplicateStun) {
              merged.push(srv);
            }
          }
          const turnCount = merged.filter((s) =>
            typeof s.urls === 'string'
              ? /^turns?:/i.test(s.urls)
              : Array.isArray(s.urls) && s.urls.some((u) => /^turns?:/i.test(String(u)))
          ).length;
          if (turnCount > 0) {
            return res.status(200).json({
              iceServers: merged,
              diagnostics: {
                turnConfigured: true,
                totalIceUrlCount: merged.length,
                turnUrlCount: turnCount,
                hasCredentials: true,
                vercelEnv: env.VERCEL_ENV || env.NODE_ENV || 'production',
                credentialMode: 'ephemeral_rest_api',
              },
            });
          }
        }
      }
    } catch {
      // Fallback to static environment variables below
    }
  }

  // 2. Existing Vercel environment variables (TURN_* or VITE_TURN_*)
  const result = parseTurnServerEntriesFromEnv(env);
  return res.status(200).json(result);
}
