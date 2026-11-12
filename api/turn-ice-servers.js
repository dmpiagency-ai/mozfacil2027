/**
 * Vercel Serverless Function: /api/turn-ice-servers
 *
 * Connects the real Metered TURN server configuration stored in Vercel project environment
 * variables (METERED_DOMAIN and METERED_TURN_CREDENTIAL_API_KEY) to the MozFácil WebRTC engine.
 *
 * Upstream Metered API:
 * https://<METERED_DOMAIN>/api/v1/turn/credentials?apiKey=<METERED_TURN_CREDENTIAL_API_KEY>
 *
 * Strict Production Rules:
 * 1. Reads real server-side environment variables configured in Vercel.
 * 2. Never invents, simulates, or hardcodes fake credentials or test accounts.
 * 3. Never logs or leaks private API keys, usernames, or passwords.
 * 4. If variables are missing (e.g. local dev preview), returns a clear 503 server error.
 * 5. If Metered API fails, returns a clear 502 server error.
 * 6. Applies a safe 5-minute cache to protect against provider rate limits without letting
 *    stale credentials linger.
 */

let cachedIceServers = null;
let cacheExpiresAt = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, max-age=300');

  if (req.method && req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({
      error: 'Método não permitido.',
      code: 'METHOD_NOT_ALLOWED',
    });
  }

  const env = process.env || {};
  const meteredDomain = (
    env.METERED_DOMAIN ||
    env.METERED_APP_DOMAIN ||
    ''
  ).trim();

  const apiKey = (
    env.METERED_TURN_CREDENTIAL_API_KEY ||
    env.METERED_SECRET_KEY ||
    env.TURN_API_KEY ||
    ''
  ).trim();

  // 1. When running without production Vercel environment variables
  if (!meteredDomain || !apiKey) {
    return res.status(503).json({
      error:
        'As variáveis de ambiente METERED_DOMAIN e METERED_TURN_CREDENTIAL_API_KEY não estão disponíveis neste ambiente de desenvolvimento.',
      code: 'MISSING_METERED_CONFIG',
      environment: env.VERCEL_ENV || env.NODE_ENV || 'development',
      advice:
        'A configuração TURN Metered real está configurada no projeto Vercel de produção. Faça deploy na Vercel para carregar as credenciais ativas.',
    });
  }

  // 2. Return cached ICE servers if fresh
  const now = Date.now();
  if (cachedIceServers && Array.isArray(cachedIceServers) && now < cacheExpiresAt) {
    return res.status(200).json({
      iceServers: cachedIceServers,
      source: 'metered_production_cached',
      cached: true,
    });
  }

  // 3. Request official Metered REST API
  const cleanDomain = meteredDomain.replace(/^https?:\/\//, '').replace(/\/+$/, '');
  const meteredEndpoint = `https://${cleanDomain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(apiKey)}`;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 7000);

    const upstreamRes = await fetch(meteredEndpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
      signal: controller.signal,
    });
    clearTimeout(timeout);

    if (!upstreamRes.ok) {
      const upstreamStatus = upstreamRes.status;
      return res.status(502).json({
        error: `O fornecedor Metered retornou erro HTTP ${upstreamStatus} ao gerar credenciais TURN.`,
        code: 'METERED_UPSTREAM_ERROR',
        upstreamStatus,
      });
    }

    const data = await upstreamRes.json();

    // 4. Validate ICE server array
    if (!Array.isArray(data) || data.length === 0) {
      return res.status(502).json({
        error: 'A resposta do fornecedor Metered não contém uma lista válida de servidores ICE.',
        code: 'INVALID_METERED_RESPONSE',
      });
    }

    const validatedServers = [];
    for (const item of data) {
      if (!item) continue;
      if (typeof item.urls === 'string' && item.urls.trim()) {
        validatedServers.push(item);
      } else if (Array.isArray(item.urls) && item.urls.length > 0) {
        validatedServers.push(item);
      }
    }

    if (validatedServers.length === 0) {
      return res.status(502).json({
        error: 'Nenhum servidor ICE válido retornado pela API Metered.',
        code: 'EMPTY_ICE_SERVERS',
      });
    }

    // Cache valid response
    cachedIceServers = validatedServers;
    cacheExpiresAt = now + CACHE_TTL_MS;

    return res.status(200).json({
      iceServers: validatedServers,
      source: 'metered_production',
      cached: false,
    });
  } catch (err) {
    const isAbort = err && (err.name === 'AbortError' || err.code === 20);
    return res.status(504).json({
      error: isAbort
        ? 'Tempo limite esgotado ao contactar a API do Metered TURN.'
        : 'Falha de rede ao consultar o serviço Metered TURN.',
      code: isAbort ? 'METERED_TIMEOUT' : 'METERED_NETWORK_ERROR',
    });
  }
}
