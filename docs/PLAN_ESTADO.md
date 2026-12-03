# Estado del plan de implementación (modo de pruebas con datos ficticios)

Con `VITE_USE_MOCK=false` el frontend deja de usar datos ficticios en las pantallas nuevas.

| Fase | Estado |
|---|---|
| 0 Contrato | Borrador en `docs/API_CONTRACT.md` (falta prueba de humo en entorno desplegado). |
| 1 Fundamentos | Hecho: TanStack Query, Sonner, normalización de errores/paginación, `MockBanner`. |
| 2 Sesión/perfil | Parcial: `/profile` de solo lectura con RUT enmascarado. Falta retorno a ruta original y revocación de sesión. |
| 3 Cursos | Parcial: dashboard sobre inscripciones; detalle de curso sigue con datos de ejemplo. |
| 4 Tareas/entregas | Hecho (con fallback ficticio): `/student/pending`, `/tasks/:id`, `/receipts/:id`, borrador, confirmación, progreso y cancelación. |
| 5 Notificaciones | Hecho: REST + WebSocket con reconexión, dedupe, ping y re-sincronización. |
| 6 Docente | Pendiente: pantallas existentes usan datos de ejemplo. |
| 7 Administración | Pendiente: igual; auditoría bloqueada por backend. |
| 8 Mensajería/calendario | Pendiente (bloqueado por backend). |
| 9 Responsive/a11y | Parcial: texto mínimo 12 px, etiquetas de formularios. Falta verificación visual en 320–1440 px. |
| 10 Pruebas | Pendiente: no hay runner de pruebas instalado. |
