const LIVEKIT_URL = 'wss://milive-tpxli2tt.livekit.cloud';
const LIVEKIT_TOKEN_TTL_SECONDS = 15 * 60;
const FIREBASE_AUTH_LOOKUP_URL = 'https://identitytoolkit.googleapis.com/v1/accounts:lookup';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_DATABASE_SCOPE = 'https://www.googleapis.com/auth/firebase.database';

const gifts = Object.freeze({
  rose: { name: 'Rosa', emoji: '🌹', price: 10 },
  crown: { name: 'Corona VIP', emoji: '👑', price: 500 },
  unicorn: { name: 'Unicornio', emoji: '🦄', price: 120 },
  fireworks: { name: 'Fuegos', emoji: '🎆', price: 80 },
  diamond: { name: 'Diamante', emoji: '💎', price: 250 },
  rocket: { name: 'Cohete', emoji: '🚀', price: 300 }
});

let cachedAdminToken;
let cachedAdminTokenExpiresAt = 0;

function jsonResponse(body, status, origin) {
  const headers = new Headers({
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store'
  });
  if (origin) {
    headers.set('access-control-allow-origin', origin);
    headers.set('access-control-allow-methods', 'POST, OPTIONS');
    headers.set('access-control-allow-headers', 'Authorization, Content-Type');
    headers.set('vary', 'Origin');
  }
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers });
}

function allowedOrigin(origin, env) {
  if (!origin) return '';
  const allowed = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(value => value.trim())
    .filter(Boolean);
  return allowed.includes(origin) ? origin : null;
}

function base64UrlEncode(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/g, '');
}

function encodeJson(value) {
  return base64UrlEncode(new TextEncoder().encode(JSON.stringify(value)));
}

function decodeBase64Url(value) {
  const base64 = value.replaceAll('-', '+').replaceAll('_', '/');
  const padded = base64 + '='.repeat((4 - base64.length % 4) % 4);
  return Uint8Array.from(atob(padded), character => character.charCodeAt(0));
}

async function signLiveKitToken(env, payload) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.LIVEKIT_API_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const unsigned = `${encodeJson({ alg: 'HS256', typ: 'JWT' })}.${encodeJson(payload)}`;
  const signature = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(unsigned));
  return `${unsigned}.${base64UrlEncode(new Uint8Array(signature))}`;
}

async function verifyFirebaseIdToken(idToken, env) {
  const response = await fetch(
    `${FIREBASE_AUTH_LOOKUP_URL}?key=${encodeURIComponent(env.FIREBASE_API_KEY)}`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ idToken })
    }
  );
  if (!response.ok) return null;
  const result = await response.json();
  const account = result.users?.[0];
  if (!account?.localId || account.disabled) return null;
  return { uid: account.localId, name: account.displayName || '' };
}

async function authenticate(request, env) {
  const authorization = request.headers.get('authorization') || '';
  if (!authorization.startsWith('Bearer ')) return null;
  const idToken = authorization.slice(7).trim();
  if (!idToken) return null;
  return verifyFirebaseIdToken(idToken, env);
}

function databaseUrl(env, path) {
  const base = env.FIREBASE_DATABASE_URL.replace(/\/+$/g, '');
  const encodedPath = path.split('/').map(encodeURIComponent).join('/');
  return `${base}/${encodedPath}.json`;
}

async function getAdminAccessToken(env) {
  const now = Math.floor(Date.now() / 1000);
  if (cachedAdminToken && cachedAdminTokenExpiresAt - 60 > now) return cachedAdminToken;

  let serviceAccount;
  try {
    serviceAccount = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT);
  } catch {
    throw new Error('La credencial de Firebase no está configurada como JSON válido.');
  }
  if (!serviceAccount.client_email || !serviceAccount.private_key) {
    throw new Error('La credencial de Firebase no contiene client_email y private_key.');
  }

  const issuedAt = now;
  const claims = {
    iss: serviceAccount.client_email,
    scope: GOOGLE_DATABASE_SCOPE,
    aud: GOOGLE_TOKEN_URL,
    iat: issuedAt,
    exp: issuedAt + 3600
  };
  const unsigned = `${encodeJson({ alg: 'RS256', typ: 'JWT' })}.${encodeJson(claims)}`;
  const pem = serviceAccount.private_key.replace(/\\n/g, '\n');
  const der = decodeBase64Url(pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s/g, ''));
  const signingKey = await crypto.subtle.importKey(
    'pkcs8',
    der,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    signingKey,
    new TextEncoder().encode(unsigned)
  );
  const assertion = `${unsigned}.${base64UrlEncode(new Uint8Array(signature))}`;
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  });
  if (!response.ok) throw new Error('Firebase rechazó la credencial de servicio.');
  const token = await response.json();
  if (!token.access_token) throw new Error('Firebase no devolvió un token de servicio.');
  cachedAdminToken = token.access_token;
  cachedAdminTokenExpiresAt = now + Number(token.expires_in || 3600);
  return cachedAdminToken;
}

async function firebaseAdminRequest(path, env, options = {}) {
  const accessToken = await getAdminAccessToken(env);
  const url = new URL(databaseUrl(env, path));
  url.searchParams.set('access_token', accessToken);
  const headers = new Headers(options.headers || {});
  if (options.etag) headers.set('if-match', options.etag);
  if (options.wantEtag) headers.set('X-Firebase-ETag', 'true');
  if (options.body !== undefined) headers.set('content-type', 'application/json');
  return fetch(url, {
    method: options.method || 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  });
}

async function readBalance(env, uid) {
  const response = await firebaseAdminRequest(`users/${uid}/Diamonds`, env, { wantEtag: true });
  if (!response.ok) throw new Error('No se pudo consultar el saldo.');
  return {
    balance: Number(await response.json()) || 0,
    etag: response.headers.get('etag')
  };
}

async function updateBalance(env, uid, amount) {
  const path = `users/${uid}/Diamonds`;
  for (let attempt = 0; attempt < 8; attempt++) {
    const current = await readBalance(env, uid);
    if (!current.etag) throw new Error('Firebase no devolvió la versión del saldo.');
    const nextBalance = amount(current.balance);
    if (nextBalance === undefined) return { committed: false, balance: current.balance };
    const response = await firebaseAdminRequest(path, env, {
      method: 'PUT',
      body: nextBalance,
      etag: current.etag
    });
    if (response.status === 412) continue;
    if (!response.ok) throw new Error('No se pudo actualizar el saldo.');
    return { committed: true, balance: Number(await response.json()) || 0 };
  }
  throw new Error('El saldo cambió varias veces. Inténtalo de nuevo.');
}

async function handleLiveKit(request, env) {
  const user = await authenticate(request, env);
  if (!user) return { status: 401, body: { error: 'Sesión inválida o expirada.' } };

  let body;
  try {
    body = await request.json();
  } catch {
    return { status: 400, body: { error: 'Solicitud JSON inválida.' } };
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { status: 400, body: { error: 'Solicitud JSON inválida.' } };
  }
  const roomName = String(body.roomName || '').trim().slice(0, 80).replace(/[^a-zA-Z0-9_-]/g, '');
  const displayName = String(body.displayName || user.name || 'Usuario').trim().slice(0, 80);
  const isHost = body.host === true;
  if (!roomName || !displayName) {
    return { status: 400, body: { error: 'Nombre de sala o usuario no válido.' } };
  }

  const sessionResponse = await firebaseAdminRequest(`liveSessions/${roomName}`, env);
  if (!sessionResponse.ok) throw new Error('No se pudo verificar el estado del Live.');
  const session = await sessionResponse.json();
  if (!session?.active) return { status: 404, body: { error: 'La transmisión no está activa.' } };
  if (isHost && (roomName !== user.uid || session.hostUid !== user.uid)) {
    return { status: 403, body: { error: 'Solo el propietario puede transmitir en esta sala.' } };
  }

  const now = Math.floor(Date.now() / 1000);
  const token = await signLiveKitToken(env, {
    iss: env.LIVEKIT_API_KEY,
    sub: user.uid,
    name: displayName,
    nbf: now,
    iat: now,
    exp: now + LIVEKIT_TOKEN_TTL_SECONDS,
    video: {
      roomJoin: true,
      room: roomName,
      canPublish: isHost,
      canSubscribe: true,
      canPublishData: isHost
    }
  });
  return { status: 200, body: { url: LIVEKIT_URL, token } };
}

async function handleGiftPurchase(request, env) {
  const user = await authenticate(request, env);
  if (!user) return { status: 401, body: { error: 'Sesión inválida o expirada.' } };

  let body;
  try {
    body = await request.json();
  } catch {
    return { status: 400, body: { error: 'Solicitud JSON inválida.' } };
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { status: 400, body: { error: 'Solicitud JSON inválida.' } };
  }
  const giftId = body.giftId;
  const gift = gifts[giftId];
  if (!gift) return { status: 400, body: { error: 'Regalo no válido.' } };

  const current = await readBalance(env, user.uid);
  if (current.balance < gift.price) {
    return { status: 409, body: { error: 'No tienes diamantes suficientes.' } };
  }

  const debit = await updateBalance(env, user.uid, value =>
    value >= gift.price ? value - gift.price : undefined
  );
  if (!debit.committed) {
    return { status: 409, body: { error: 'El saldo cambió; vuelve a intentarlo.' } };
  }
  const balance = debit.balance;

  try {
    const response = await firebaseAdminRequest(`inventory/${user.uid}`, env, {
      method: 'POST',
      body: { giftId, ...gift, boughtAt: Date.now() }
    });
    if (!response.ok) throw new Error('No se pudo guardar el regalo.');
  } catch (error) {
    await updateBalance(env, user.uid, value => value + gift.price);
    throw error;
  }
  return { status: 200, body: { balance } };
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('origin') || '';
    const permittedOrigin = allowedOrigin(origin, env);
    if (origin && permittedOrigin === null) {
      return jsonResponse({ error: 'Origen no permitido.' }, 403);
    }
    if (request.method === 'OPTIONS') {
      if (!permittedOrigin) return jsonResponse({ error: 'Origen no permitido.' }, 403);
      return jsonResponse({}, 204, permittedOrigin);
    }
    if (request.method !== 'POST') {
      return jsonResponse({ error: 'Método no permitido.' }, 405, permittedOrigin);
    }

    const path = new URL(request.url).pathname;
    try {
      let result;
      if (path === '/api/livekit-token') result = await handleLiveKit(request, env);
      else if (path === '/api/purchase-gift') result = await handleGiftPurchase(request, env);
      else return jsonResponse({ error: 'Ruta no encontrada.' }, 404, permittedOrigin);
      return jsonResponse(result.body, result.status, permittedOrigin);
    } catch (error) {
      console.error('MiLive API error:', error);
      return jsonResponse({ error: 'No se pudo completar la solicitud.' }, 500, permittedOrigin);
    }
  }
};
