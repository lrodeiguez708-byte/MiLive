import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import worker from './index.js';

const originalFetch = globalThis.fetch;
const { privateKey: servicePrivateKey } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  publicKeyEncoding: { type: 'spki', format: 'pem' }
});
const env = {
  ALLOWED_ORIGINS: 'https://milive-1d50a.web.app',
  FIREBASE_API_KEY: 'test-api-key',
  FIREBASE_DATABASE_URL: 'https://milive-test-default-rtdb.firebaseio.com',
  FIREBASE_SERVICE_ACCOUNT: JSON.stringify({
    client_email: 'worker@test-project.iam.gserviceaccount.com',
    private_key: servicePrivateKey
  }),
  LIVEKIT_API_KEY: 'test-livekit-key',
  LIVEKIT_API_SECRET: 'test-livekit-secret'
};

function request(path, { origin = 'https://milive-1d50a.web.app', body, token = 'firebase-id-token' } = {}) {
  return new Request(`https://milive-api.test${path}`, {
    method: 'POST',
    headers: {
      origin,
      authorization: `Bearer ${token}`,
      'content-type': 'application/json'
    },
    body: JSON.stringify(body || {})
  });
}

function installAuthStub(t, uid = 'user-1', handleDatabase = async () => {
  throw new Error('Unexpected Firebase Database request.');
}) {
  globalThis.fetch = async (input, init) => {
    const url = new URL(input);
    if (url.hostname === 'identitytoolkit.googleapis.com') {
      return Response.json({ users: [{ localId: uid, displayName: 'MiLive User' }] });
    }
    if (url.hostname === 'oauth2.googleapis.com') {
      return Response.json({ access_token: 'admin-access-token', expires_in: 3600 });
    }
    return handleDatabase(url, init);
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
  });
}

test('rejects browser requests from an origin outside the allowlist', async t => {
  let contactedFirebase = false;
  globalThis.fetch = async () => {
    contactedFirebase = true;
    return Response.json({ users: [] });
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const response = await worker.fetch(request('/api/livekit-token', {
    origin: 'https://attacker.example',
    body: { roomName: 'room-1' }
  }), env);

  assert.equal(response.status, 403);
  assert.equal(contactedFirebase, false);
});

test('answers an allowed browser preflight without contacting Firebase', async t => {
  let contactedFirebase = false;
  globalThis.fetch = async () => {
    contactedFirebase = true;
    return Response.json({});
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const response = await worker.fetch(new Request('https://milive-api.test/api/livekit-token', {
    method: 'OPTIONS',
    headers: { origin: 'https://milive-1d50a.web.app' }
  }), env);

  assert.equal(response.status, 204);
  assert.equal(response.headers.get('access-control-allow-origin'), 'https://milive-1d50a.web.app');
  assert.equal(contactedFirebase, false);
});

test('issues a view-only LiveKit token for an authenticated viewer', async t => {
  installAuthStub(t, 'viewer-1', async url => {
    assert.equal(url.pathname, '/liveSessions/host-1.json');
    return Response.json({ active: true, hostUid: 'host-1' });
  });

  const response = await worker.fetch(request('/api/livekit-token', {
    body: { roomName: 'host-1', displayName: 'Espectador', host: false }
  }), env);
  const body = await response.json();

  assert.equal(response.status, 200);
  const payload = JSON.parse(Buffer.from(body.token.split('.')[1], 'base64url').toString());
  assert.equal(payload.video.room, 'host-1');
  assert.equal(payload.video.canPublish, false);
  assert.equal(payload.video.canPublishData, false);
  assert.equal(payload.video.canSubscribe, true);
});

test('does not give a different user host privileges', async t => {
  installAuthStub(t, 'attacker-1', async () => {
    return Response.json({ active: true, hostUid: 'real-host' });
  });

  const response = await worker.fetch(request('/api/livekit-token', {
    body: { roomName: 'attacker-1', displayName: 'Atacante', host: true }
  }), env);

  assert.equal(response.status, 403);
});

test('charges the server catalog price and adds the purchased gift', async t => {
  let balance = 100;
  let inventoryItem;
  installAuthStub(t, 'buyer-1', async (url, init = {}) => {
    if (url.pathname.endsWith('/users/buyer-1/Diamonds.json')) {
      if (init.method === 'PUT') {
        assert.equal(new Headers(init.headers).get('if-match'), '"balance-v1"');
        balance = JSON.parse(init.body);
        return Response.json(balance);
      }
      return new Response(String(balance), { headers: { etag: '"balance-v1"' } });
    }
    if (url.pathname.endsWith('/inventory/buyer-1.json')) {
      inventoryItem = JSON.parse(init.body);
      return Response.json({ name: '-gift-key' });
    }
    throw new Error(`Unexpected request: ${url.href}`);
  });

  const response = await worker.fetch(request('/api/purchase-gift', {
    body: { giftId: 'rose' }
  }), env);
  const body = await response.json();

  assert.equal(response.status, 200);
  assert.equal(body.balance, 90);
  assert.equal(balance, 90);
  assert.equal(inventoryItem.giftId, 'rose');
  assert.equal(inventoryItem.price, 10);
  assert.ok(inventoryItem.boughtAt);
});

test('does not grant a gift if another purchase spends the remaining balance first', async t => {
  let balanceReads = 0;
  let inventoryCreated = false;
  installAuthStub(t, 'buyer-2', async (url, init = {}) => {
    if (url.pathname.endsWith('/users/buyer-2/Diamonds.json')) {
      if (init.method === 'PUT') throw new Error('Insufficient funds must not write a balance.');
      balanceReads++;
      const currentBalance = balanceReads === 1 ? 100 : 5;
      return new Response(String(currentBalance), { headers: { etag: `"balance-${balanceReads}"` } });
    }
    if (url.pathname.endsWith('/inventory/buyer-2.json')) {
      inventoryCreated = true;
      return Response.json({ name: '-gift-key' });
    }
    throw new Error(`Unexpected request: ${url.href}`);
  });

  const response = await worker.fetch(request('/api/purchase-gift', {
    body: { giftId: 'rose' }
  }), env);

  assert.equal(response.status, 409);
  assert.equal(inventoryCreated, false);
});
