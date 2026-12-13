# Bandeja — el Strava del pádel

Nombre provisional: **Bandeja** (se puede cambiar).

## Objetivo
App web pensada primero para móvil donde los jugadores de pádel registran partidos, los comparten y ven sus estadísticas. Su gancho es la **tarjeta para historias de Instagram**, que sirve de publicidad gratis.

## Diseño
Fondo oscuro, verde lima "pelota de pádel" como acento y tipografía condensada y potente para los marcadores. Barra de navegación inferior: Feed, Registrar (+), Perfil. Botones grandes, usables con una mano.

## Fases (construye una a una, en este orden)

**Fase 1: cuentas, perfil y registrar partidos**
- Registro e inicio de sesión con email y contraseña.
- Perfil: nombre, `username` único, foto, club habitual, nivel (1.0 a 7.0) y mano (drive/revés).
- Registrar un partido en menos de 30 segundos:
  - Resultado por sets con botones grandes por set.
  - Compañero y rivales: usuarios de la app o solo nombres, con autocompletado de los habituales.
  - Lado en el que jugaste ese partido (drive/revés).
  - Club (se recuerda el último), fecha y hora de inicio, duración, foto opcional y nota.
- Editar y borrar tus partidos.
  - Visibilidad: público, solo seguidores o privado.

**Fase 2: tarjeta para historias**
- Cada partido genera una imagen vertical de 1080x1920 con resultado, jugadores, club y una media destacada.
- Se genera en el navegador (canvas o html-to-image) y se comparte con la Web Share API, con descarga como alternativa. Hay que probarla en iOS.
- Aparece justo al guardar el partido.
- Modo invitado: crear la tarjeta sin cuenta, sin guardar nada, con un aviso para registrarse y conservarla.

**Fase 3: social**
- Buscar y seguir jugadores.
- Feed con los partidos de la gente que sigues, con likes y comentarios.
- Jugadores añadidos solo por nombre reciben un enlace de invitación del partido; al abrirlo y registrarse, el partido pasa a su perfil.
- Bloquear y denunciar usuarios o comentarios.

**Fase 4: estadísticas del perfil**
- Partidos jugados, % de victorias, racha actual y % de sets ganados.
- Compañeros más frecuentes y con quién ganas más.
- Rendimiento por lado (drive/revés), por club y por franja horaria.
- Gráfica de actividad mensual.

**Fase 5: confirmación y clubes**
- Los rivales confirman o rechazan el resultado. Solo los partidos confirmados cuentan en rankings.
- Ranking por club.
- Notificaciones dentro de la app (likes, comentarios, confirmaciones).
- Resumen semanal por email.

**Fase 6 (más adelante): relojes**
- Importar pulsaciones, calorías y duración desde Strava o Garmin.
- La API de Strava limita mucho a terceros y Garmin exige aprobación como empresa, así que hay que validarlo antes. Apple Salud solo es posible con app nativa. Alternativa: entrada manual.

## Detalles técnicos
- Cuentas con email y contraseña, base de datos y almacenamiento de fotos.
- Tablas:
  - `profiles` (con `username` único y `level` numérico)
  - `clubs` (nombre, ciudad)
  - `matches` (sets en jsonb, `club_id`, `played_at` con fecha y hora, duración, foto, visibilidad, estado de confirmación, `invite_token`)
  - `match_players` (usuario o nombre libre, equipo A/B, lado jugado; índice en `user_id`)
  - `follows`
  - `likes`
  - `comments`
  - `blocks`, `reports`, `notifications`
- RLS:
  - Con sesión se leen perfiles y partidos públicos.
  - Los partidos "solo seguidores" y "privados" se filtran por visibilidad.
  - Cada usuario solo edita lo suyo.
- Estadísticas con vistas sobre `matches` y `match_players`. Pasar a vistas materializadas solo si van lentas.
- Rutas: `/`, `/login`, `/feed`, `/registrar`, `/partido/$id`, `/u/$username`, `/buscar`.

## Ideas opcionales
Retos semanales, insignias y niveles tipo Playtomic.