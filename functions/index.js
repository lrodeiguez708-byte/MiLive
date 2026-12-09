const { onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { AccessToken } = require('livekit-server-sdk');

initializeApp();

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

    try {
      const decoded = await getAuth().verifyIdToken(idToken);
      const roomName = String(req.body.roomName || '')
        .trim()
        .slice(0, 80)
        .replace(/[^a-zA-Z0-9_-]/g, '');
      const displayName = String(req.body.displayName || decoded.name || 'Usuario')
        .trim()
        .slice(0, 80);

      if (!roomName) {
        return res.status(400).json({ error: 'Nombre de sala no válido' });
      }

      const token = new AccessToken(livekitApiKey.value(), livekitApiSecret.value(), {
        identity: decoded.uid,
        name: displayName,
        ttl: '15m'
      });

      token.addGrant({
        roomJoin: true,
        room: roomName,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true
      });

      return res.json({
        url: livekitUrl,
        token: await token.toJwt()
      });
    } catch (error) {
      console.error(error);
      return res.status(401).json({ error: 'Sesión o configuración inválida' });
    }
  }
);
