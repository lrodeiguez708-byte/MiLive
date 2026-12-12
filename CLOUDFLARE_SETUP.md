# Configuración de la API gratuita con Cloudflare Workers

El Worker sustituye las rutas de Firebase Functions para emitir tokens de LiveKit y comprar regalos. Firebase Hosting y Realtime Database permanecen en el plan Spark.

## 1. Crear y publicar el Worker

Instala Wrangler y accede a tu cuenta de Cloudflare desde Termux:

```bash
npm install --global wrangler
wrangler login
cd ~/MiLive/workers/api
wrangler deploy
```

Al finalizar, Wrangler muestra una URL similar a `https://milive-api.TU_SUBDOMINIO.workers.dev`. Guarda el subdominio: lo usarás en el paso 4.

## 2. Crear una cuenta de servicio de Firebase

En Google Cloud Console, abre el proyecto `milive-1d50a` y crea una cuenta de servicio con permiso de administrador de Realtime Database. Genera una clave JSON y guárdala solo en un lugar privado; permite al Worker actualizar el saldo y el inventario.

Configura estos secretos de Wrangler en `workers/api`:

```bash
wrangler secret put LIVEKIT_API_KEY
wrangler secret put LIVEKIT_API_SECRET
wrangler secret put FIREBASE_SERVICE_ACCOUNT
```

Wrangler pide cada valor en la terminal. Para LiveKit, pega las credenciales de tu proyecto. Para `FIREBASE_SERVICE_ACCOUNT`, pega el JSON completo en una sola línea; puedes compactarlo en Termux sin imprimirlo con:

```bash
python -c 'import json,sys; print(json.dumps(json.load(sys.stdin), separators=(",",":")))' < ~/service-account.json | wrangler secret put FIREBASE_SERVICE_ACCOUNT
```

No subas la clave a GitHub ni la compartas en chats. Borra la copia descargada cuando termines de cargarla de forma segura.

Despliega otra vez para activar los secretos:

```bash
wrangler deploy
```

## 3. Permitir el dominio del sitio

`workers/api/wrangler.toml` ya permite los dominios Firebase Hosting `milive-1d50a.web.app` y `milive-1d50a.firebaseapp.com`. Si el sitio usa un dominio personalizado, agrega su origen exacto a `ALLOWED_ORIGINS`, separado por comas, y vuelve a desplegar.

## 4. Conectar el frontend

Edita `~/MiLive/api-config.js` y reemplaza `YOUR_ACCOUNT_SUBDOMAIN` por el subdominio que mostró Wrangler:

```js
export const API_BASE_URL = 'https://milive-api.TU_SUBDOMINIO.workers.dev';
```

Publica la web y las reglas desde la raíz del proyecto:

```bash
cd ~/MiLive
firebase login
firebase deploy --project milive-1d50a --only hosting,database
```

## Seguridad y límites

- Los secretos de LiveKit y la clave privada de Google solo se guardan en Cloudflare Worker Secrets.
- No despliegues `functions/` en Firebase Spark; la interfaz llama al Worker.
- No publiques el JSON de la cuenta de servicio ni lo guardes en `api-config.js`.
- El plan gratuito de Cloudflare tiene límites de uso. Consulta el panel de Cloudflare para vigilar el consumo.
- Puedes ejecutar las pruebas locales del Worker con `node --test` desde `workers/api`.
