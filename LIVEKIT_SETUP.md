# MiLive: transmisiones en vivo reales con LiveKit

## Configuración ya aplicada

El servidor de MiLive ya está configurado con esta URL WebSocket pública:

```text
wss://milive-tpxli2tt.livekit.cloud
```

El código no debe contener la API Secret. Esa clave solo se configura en Firebase.

## 1. Configurar las claves privadas

Desde la raíz del proyecto:

```bash
firebase login
firebase use milive-1d50a
firebase functions:secrets:set LIVEKIT_API_KEY
firebase functions:secrets:set LIVEKIT_API_SECRET
npm --prefix functions install
firebase deploy --only functions,hosting
```

Pega cada clave en el terminal cuando Firebase la solicite.

- **LIVEKIT_API_KEY**: la API Key pública del proyecto LiveKit.
- **LIVEKIT_API_SECRET**: el secreto privado del proyecto. Rótalo si alguna vez se compartió.

## 2. Conectar Firebase Hosting

La página `live.html` solicita el token a `/api/livekit-token`. Esta ruta se crea mediante `firebase.json` al desplegar Firebase Functions.

GitHub Pages puede alojar la interfaz, pero `/api/livekit-token` solo existe después del despliegue en Firebase.

## 3. Abrir y probar

1. Abre la versión desplegada en Firebase Hosting o `/live.html`.
2. Inicia sesión con una cuenta de MiLive.
3. Escribe un nombre de sala y tu nombre.
4. Pulsa **Crear / iniciar Live**.
5. Permite cámara y micrófono.
6. Abre otro teléfono o ventana con la misma sala para probar la recepción.

## Seguridad

- El token se genera exclusivamente en Firebase Functions.
- El navegador debe iniciar sesión con Firebase.
- El API Secret permanece fuera del navegador y del repositorio.
- El UID se usa como identidad del participante.
- Antes de abrir el servicio al público conviene añadir límites y moderación de salas.
