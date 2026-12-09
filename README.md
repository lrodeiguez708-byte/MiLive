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

## Seguridad necesaria antes de producción

Este proyecto usa Firebase. Debes configurar reglas de Realtime Database que impidan:

- Leer o modificar el perfil de otro usuario.
- Darse VIP, diamantes o USDT desde el navegador.
- Eliminar publicaciones ajenas sin autorización.
- Crear o resolver reportes sin las validaciones correspondientes.
- Acceder a retiros sin un rol administrativo verificado.

Las funciones sensibles de moderación y entrega de premios deben validarse en Firebase Cloud Functions mediante el token del usuario, el UID administrador y el rol almacenado en la base de datos.
