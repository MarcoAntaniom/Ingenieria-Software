# Contrato de API (borrador verificado contra el código local)

Prefijo: `/api/v1/`. Fuente: `backend/config/urls.py` y `backend/apps/*/urls.py` (rama `backend`).
**Estado:** verificado solo por lectura de código. Falta ejecutar solicitudes de humo contra el entorno desplegado.

| Dominio | Método y ruta | Notas |
|---|---|---|
| Usuarios | `POST usuarios/login/` | Respuesta `{ mensaje, datos: { access, refresh, usuario } }`. 401 credenciales, 403 cuenta inactiva. |
| Usuarios | `POST usuarios/refresh/`, `GET usuarios/me/` | Refresh verifica `Usuarios.activo`. |
| Usuarios | `GET usuarios/read/`, `POST usuarios/create/`, `PUT/PATCH usuarios/update/{id}/` | Listar/crear solo ADMIN. Edición propia o ADMIN. |
| Académico | CRUD `carreras/ departamentos/ periodos-academicos/ estados-inscripcion/ asignaturas/ secciones/ secciones-docentes/ inscripciones/` | Paginado `{count,next,previous,results}`. Inscripciones filtradas por estudiante si el rol lo es. |
| Tareas | CRUD `academico/tareas/` | Modelo `academico.Tarea` (fuente de verdad propuesta). |
| Entregas | `GET academico/entregas-tareas/`, `POST .../guardar-borrador/` (multipart: `tarea`, `archivo`, `comentario_estudiante`) | Archivo máx. 50 MB, extensiones validadas en servidor. |
| Entregas | `POST .../{id}/confirmar-envio/` | Devuelve `{ mensaje, comprobante }`. |
| Entregas | `POST .../{id}/poner-en-revision/`, `.../{id}/reabrir-entrega/` | Docente. |
| Entregas | `GET .../mis-pendientes/` | Array simple (sin paginación). |
| Notificaciones | `GET notificaciones/?leida=&tipo=`, `GET notificaciones/tipos/`, `GET notificaciones/no-leidas/contador/` → `{ no_leidas }` | Paginado. |
| Notificaciones | `POST notificaciones/{id}/leer/`, `POST notificaciones/leer-todas/` | La segunda responde 204 sin cuerpo. |
| Tiempo real | `WS /ws/notificaciones/?token=<access>` | Eventos `{type:'notification', notification}`; `ping`→`pong`; cierre 4401 = no autenticado. |
| Comunicación | `anuncios/ foros/ temas/ mensajes-foro/ mensajes-directos/` (router) | Falta API de conversaciones. |

## Bloqueos de backend (no se simulan como terminados)
1. `mis-pendientes` no filtra por las secciones del estudiante (calcula `secciones_estudiante` pero no lo usa).
2. `EntregaTarea.estudiante` apunta a `User` de Django, no a `usuarios.Usuarios`.
3. No hay consulta posterior de comprobantes.
4. No hay endpoints de calendario, auditoría, materiales de curso, calificación, ni logout/revocación de refresh.
5. Dos modelos `Tarea` (`academico` y `evaluaciones`): falta decidir el canónico.

## Correcciones de la retroalimentación (Evaluación 3)

- `POST /usuarios/create/` y `PUT /usuarios/update/<id>/`: el RUT se valida (formato + dígito verificador, módulo 11), se guarda normalizado (`12345678-5`) y no puede repetirse.
- `GET /usuarios/read/?rol=DOCENTE&activo=true&q=texto`: filtros por rol, estado y búsqueda en nombre, RUT o correo.
- `POST /academico/secciones/` (solo ADMIN): exige `docente_titular_id`; crea la asignación `SeccionDocente` titular en la misma transacción. `secciones-docentes/` también es solo ADMIN para escribir.
- `POST /academico/secciones/<id>/anular/` (solo ADMIN): anulación lógica (`anulada`, `anulada_en`). Se conservan inscripciones, tareas y entregas; se bloquean tareas y entregas nuevas. `DELETE` de una sección con tareas o inscripciones devuelve 409.
- `DELETE /academico/tareas/<id>/`: docente/admin; 409 si la tarea ya tiene entregas.
- `GET /academico/tareas/?estado_entrega=entregada|no_entregada&q=texto` (estudiante) y `GET /academico/tareas/<id>/estado-entregas/?estado=entregada|no_entregada` (docente/admin: estudiantes de la sección que entregaron o no).
- Mensajería: `POST /comunicacion/conversaciones/` (`participantes_ids`, `titulo`; 1:1 reutiliza la existente), `GET /comunicacion/conversaciones/`, `GET .../<id>/mensajes/`, `POST .../<id>/marcar-leida/` (campo `no_leidos`). `mensajes-directos/` ahora es solo crear/leer; PUT, PATCH y DELETE devuelven 405.
