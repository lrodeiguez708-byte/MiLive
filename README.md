# MiLive

## Funcionalidades incluidas

- Registro, inicio de sesión y recuperación de contraseña.
- Publicaciones sociales y transmisión en vivo con LiveKit.
- Centro de administración con estadísticas de usuarios y publicaciones.
- Gestión de VIP, diamantes, USDT y bloqueo de cuentas.
- Moderación de publicaciones y solicitudes de retiro.
- Reportes administrativos y resolución de denuncias.
- Chat público por salas en tiempo real.
- Centro de notificaciones por usuario.
- Menú administrativo adaptable para móvil y escritorio.
- Perfiles públicos con biografía, seguidores, seguidos y publicaciones.
- Directorio de personas y seguimiento entre usuarios.
- Me gusta y comentarios en publicaciones.
- Mensajes privados con lista de conversaciones.
- Historias con vistas y reacciones.
- Compra de regalos con diamantes e inventario personal.
- Navegación móvil fija, perfiles con vista previa y enlaces sociales, historias y transmisiones destacadas.
- Transmisiones con estados de conexión, espectadores, reacciones, chat en vivo y controles de pantalla completa.
- Aplicación web instalable (PWA) con recursos de interfaz disponibles sin conexión.

## Mejoras de interfaz y aplicación móvil

La navegación móvil se muestra en pantallas pequeñas sin reemplazar los menús de escritorio. Los esqueletos de carga se usan mientras llegan las publicaciones, perfiles, mensajes e historias. La portada y la foto de perfil aceptan enlaces HTTPS; los enlaces de Instagram y TikTok se limitan a sus dominios oficiales.

MiLive puede instalarse como aplicación cuando se sirve desde HTTPS. El modo sin conexión conserva únicamente la estructura pública de la aplicación; no almacena en caché mensajes, perfiles autenticados ni respuestas de Firebase.

## Transmisiones en vivo

Cada transmisión se publica bajo el UID de quien la inicia. Los tokens de LiveKit permiten publicar solo al propietario de una sesión activa; los demás usuarios reciben permisos de visualización. Las reglas de Realtime Database limitan el contador de espectadores y el chat a usuarios autenticados y sesiones activas.

## Seguridad necesaria antes de producción

Este proyecto usa Firebase. Debes configurar reglas de Realtime Database que impidan:

- Leer o modificar el perfil de otro usuario.
- Darse VIP, diamantes o USDT desde el navegador.
- Eliminar publicaciones ajenas sin autorización.
- Crear o resolver reportes sin las validaciones correspondientes.
- Acceder a retiros sin un rol administrativo verificado.

Las compras de regalos se validan en Firebase Cloud Functions; el precio se obtiene del catálogo del servidor y el saldo se descuenta mediante una transacción. Despliega Functions, Hosting y las reglas de Realtime Database con `firebase deploy --only functions,hosting,database` desde la raíz del repositorio.

Los campos públicos se guardan por separado de los datos privados del perfil. Mantén las reglas de Realtime Database desplegadas: permiten que cada usuario gestione solo sus seguimientos, reacciones, comentarios y mensajes, y reservan el saldo de diamantes para el administrador y la función de compra.
