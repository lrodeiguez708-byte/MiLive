# MiLive: transmisiones en vivo reales con LiveKit

## 1. Crear LiveKit Cloud
1. Abre LiveKit Cloud y crea un proyecto.
2. Copia el WebSocket URL del proyecto, la API Key y el API Secret.
3. No publiques el API Secret en GitHub ni dentro de `live.html`.

## 2. Activar Firebase Functions
Desde la raíz del proyecto:

```bash
npm install -g firebase-tools
firebase login
firebase use milive-1d50a
firebase functions:secrets:set LIVEKIT_URL
firebase functions:secrets:set LIVEKIT_API_KEY
firebase functions:secrets:set LIVEKIT_API_SECRET
npm --prefix functions install
firebase deploy --only functions,hosting
```

Pega cada secreto en el terminal. Para `LIVEKIT_URL` usa el valor `wss://...` mostrado por LiveKit Cloud.

## 3. Conectar Firebase Hosting
GitHub Pages puede alojar `live.html`, pero `/api/livekit-token` solo existe en Firebase Hosting después del despliegue. Publicar esta página en GitHub sin desplegar Firebase hará que el botón muestre un error de conexión.

## 4. Abrir y probar
1. Abre la versión desplegada en Firebase Hosting o `/live.html`.
2. Inicia sesión con una cuenta de MiLive.
3. Pon un nombre de sala y tu nombre.
4. Pulsa **Crear / iniciar Live**.
5. Permite cámara y micrófono.
6. Abre otra ventana o móvil con la misma sala para probar espectador/anfitrión.

## 5. Seguridad
- El token se genera exclusivamente en Firebase Functions.
- La cuenta debe iniciar sesión en Firebase.
- El API Secret permanece fuera del navegador.
- El UID se usa como identidad del participante.
- Añade moderación y límites de sala antes de abrirlo al público.

## 6. Monetización posterior
Este módulo transmite video real, pero todavía no cobra ni entrega diamantes automáticamente. La monetización requiere confirmar proveedores de pago, webhooks, impuestos y reglas antifraude, además de Cloud Functions protegidas.
