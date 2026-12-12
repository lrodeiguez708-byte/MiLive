# MiLive: transmisiones en vivo reales con LiveKit

## Configuración

El servidor de MiLive usa esta URL WebSocket pública:

```text
wss://milive-tpxli2tt.livekit.cloud
```

El código no debe contener la API Secret. Para despliegues sin Firebase Blaze, los tokens se firman en Cloudflare Workers.

## 1. Configurar el backend gratuito

Sigue `CLOUDFLARE_SETUP.md` para publicar el Worker. Guarda `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` y la credencial de Firebase solo como secretos de Cloudflare.

## 2. Abrir y probar

1. Abre la versión desplegada en Firebase Hosting o `/live.html`.
2. Inicia sesión con una cuenta de MiLive.
3. Entra por el botón **Transmitir** para iniciar una sala, o abre el enlace de una transmisión activa.
4. Permite cámara y micrófono si eres el anfitrión.
5. Abre el enlace público desde otro teléfono o ventana para probar la recepción.

## Seguridad

- El token se genera exclusivamente en Cloudflare Workers.
- El navegador debe iniciar sesión con Firebase.
- El API Secret y la clave privada de Firebase permanecen fuera del navegador y del repositorio.
- El UID se usa como identidad del participante.
- Los espectadores reciben permisos de solo visualización.
