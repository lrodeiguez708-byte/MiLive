const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { getDatabase } = require('firebase-admin/database');
const { AccessToken } = require('livekit-server-sdk');

initializeApp({
  databaseURL: 'https://milive-1d50a-default-rtdb.firebaseio.com'
});

const livekitUrl = 'wss://milive-tpxli2tt.livekit.cloud';
const livekitApiKey = defineSecret('LIVEKIT_API_KEY');
const livekitApiSecret = defineSecret('LIVEKIT_API_SECRET');

exports.livekitToken = onRequest(
  {
    cors: true,
    secrets: [livekitApiKey, livekitApiSecret]
  },
  async (req, res) => {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Método no permitido' });
    }

    const authorization = req.headers.authorization || '';
    const idToken = authorization.startsWith('Bearer ')
      ? authorization.slice(7)
      : '';

    if (!idToken) {
      return res.status(401).json({ error: 'Debes iniciar sesión' });
    }

    let decoded;
    try {
      decoded = await getAuth().verifyIdToken(idToken);
    } catch (error) {
      return res.status(401).json({ error: 'Sesión inválida' });
    }

    try {
      const roomName = String(req.body.roomName || '')
        .trim()
        .slice(0, 80)
        .replace(/[^a-zA-Z0-9_-]/g, '');
      const displayName = String(req.body.displayName || decoded.name || 'Usuario')
        .trim()
        .slice(0, 80);
      const isHost = req.body.host === true;

      if (!roomName) {
        return res.status(400).json({ error: 'Nombre de sala no válido' });
      }

      const session = (await getDatabase().ref(`liveSessions/${roomName}`).get()).val();
      if (!session?.active) {
        return res.status(404).json({ error: 'La transmisión no está activa' });
      }
      if (isHost && (roomName !== decoded.uid || session.hostUid !== decoded.uid)) {
        return res.status(403).json({ error: 'Solo el propietario puede transmitir en esta sala' });
      }

      const token = new AccessToken(livekitApiKey.value(), livekitApiSecret.value(), {
        identity: decoded.uid,
        name: displayName,
        ttl: '15m'
      });

      token.addGrant({
        roomJoin: true,
        room: roomName,
        canPublish: isHost,
        canSubscribe: true,
        canPublishData: isHost
      });

      return res.json({
        url: livekitUrl,
        token: await token.toJwt()
      });
    } catch (error) {
      console.error(error);
      return res.status(500).json({ error: 'No se pudo preparar la transmisión' });
    }
  }
);

const gifts = {
  rose: { name: 'Rosa', emoji: '🌹', price: 10 },
  crown: { name: 'Corona VIP', emoji: '👑', price: 500 },
  unicorn: { name: 'Unicornio', emoji: '🦄', price: 120 },
  fireworks: { name: 'Fuegos', emoji: '🎆', price: 80 },
  diamond: { name: 'Diamante', emoji: '💎', price: 250 },
  rocket: { name: 'Cohete', emoji: '🚀', price: 300 }
};

exports.purchaseGift = onRequest({ cors: true }, async (req, res) => {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método no permitido' });
  }

  const authorization = req.headers.authorization || '';
  const idToken = authorization.startsWith('Bearer ')
    ? authorization.slice(7)
    : '';
  if (!idToken) {
    return res.status(401).json({ error: 'Debes iniciar sesión' });
  }

  let decoded;
  try {
    decoded = await getAuth().verifyIdToken(idToken);
  } catch (error) {
    return res.status(401).json({ error: 'Sesión o configuración inválida' });
  }

  try {
    const giftId = req.body?.giftId;
    const gift = gifts[giftId];
    if (!gift) {
      return res.status(400).json({ error: 'Regalo no válido' });
    }

    const database = getDatabase();
    const balanceRef = database.ref(`users/${decoded.uid}/Diamonds`);
    const result = await balanceRef.transaction(balance => {
      const current = Number(balance) || 0;
      return current >= gift.price ? current - gift.price : undefined;
    });

    if (!result.committed) {
      return res.status(409).json({ error: 'No tienes diamantes suficientes' });
    }

    try {
      await database.ref(`inventory/${decoded.uid}`).push({
        giftId,
        ...gift,
        boughtAt: Date.now()
      });
    } catch (error) {
      await balanceRef.transaction(balance => (Number(balance) || 0) + gift.price);
      throw error;
    }

    return res.json({ balance: result.snapshot.val() });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'No se pudo completar la compra' });
  }
});
