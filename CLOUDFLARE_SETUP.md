# Configuración de la API gratuita con Cloudflare Workers

El Worker sustituye las rutas de Firebase Functions para emitir tokens de LiveKit y comprar regalos. Firebase Hosting y Realtime Database permanecen en el plan Spark.

## 1. Preparar el despliegue automático

Wrangler no funciona en Termux Android/ARM64. GitHub Actions lo ejecuta en Linux cuando los cambios llegan a `main`, así que no lo instales en el teléfono.

En Cloudflare crea un API token con permisos de **Workers Scripts: Edit** y **Account Settings: Read** para la cuenta donde publicarás el Worker. En GitHub abre **MiLive → Settings → Secrets and variables → Actions → New repository secret** y agrega estos secretos:

| Nombre | Valor |
|---|---|
| `CLOUDFLARE_API_TOKEN` | El token de Cloudflare |
| `CLOUDFLARE_ACCOUNT_ID` | El Account ID de Cloudflare |
| `LIVEKIT_API_KEY` | La API Key de LiveKit |
| `LIVEKIT_API_SECRET` | El API Secret de LiveKit |
| `FIREBASE_SERVICE_ACCOUNT` | El JSON completo de la cuenta de servicio de Firebase |

El workflow `.github/workflows/deploy-worker.yml` despliega Wrangler y configura los secretos del Worker automáticamente al integrar los cambios en `main`.

Después del primer despliegue, en Cloudflare busca el Worker `milive-api` y copia su URL `workers.dev`, similar a `https://milive-api.TU_SUBDOMINIO.workers.dev`.

## 2. Crear una cuenta de servicio de Firebase

En Google Cloud Console, abre el proyecto `milive-1d50a` y crea una cuenta de servicio con permiso de administrador de Realtime Database. Genera una clave JSON y guárdala solo en un lugar privado; permite al Worker actualizar el saldo y el inventario.

No introduzcas estas credenciales en Termux ni en `api-config.js`. GitHub Actions las manda a Cloudflare como secretos del Worker; nunca se imprimen en el log del workflow.

## 3. Permitir el dominio del sitio

`workers/api/wrangler.toml` ya permite los dominios Firebase Hosting `milive-1d50a.web.app` y `milive-1d50a.firebaseapp.com`. Si el sitio usa un dominio personalizado, agrega su origen exacto a `ALLOWED_ORIGINS`, separado por comas, y vuelve a desplegar.

## 4. Conectar el frontend

Edita `~/MiLive/api-config.js` y reemplaza `YOUR_ACCOUNT_SUBDOMAIN` por el subdominio que mostró Wrangler:

```js
export const API_BASE_URL = 'https://milive-api.TU_SUBDOMINIO.workers.dev';
```

Publica la web y las reglas desde Termux, sin desplegar Functions:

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
