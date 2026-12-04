import { ROLES } from './roles'

export function resolveTourPageKey(pathname = '') {
  if (pathname === '/dashboard' || pathname === '/') return 'dashboard'
  if (/^\/cursos\/\d+/.test(pathname)) return 'curso_detalle'
  if (pathname.startsWith('/cursos')) return 'cursos'
  if (pathname.startsWith('/evaluaciones')) return 'evaluaciones'
  if (pathname.startsWith('/comunicacion')) return 'comunicacion'
  if (pathname.startsWith('/notificaciones')) return 'notificaciones'
  if (pathname.startsWith('/perfil')) return 'perfil'
  if (pathname.startsWith('/gestion/academico')) return 'gestion_academico'
  if (pathname.startsWith('/gestion/usuarios')) return 'gestion_usuarios'
  return 'dashboard'
}

export const TOUR_PAGE_LABELS = {
  dashboard: 'Panel Principal',
  cursos: 'Cursos y Secciones',
  curso_detalle: 'Aula Virtual de Sección',
  evaluaciones: 'Evaluaciones y Tareas',
  comunicacion: 'Comunicación y Foros',
  notificaciones: 'Notificaciones',
  perfil: 'Mi Perfil',
  gestion_academico: 'Catálogo Académico',
  gestion_usuarios: 'Gestión de Usuarios',
}

const TOUR_STEPS_BY_PAGE = {
  dashboard: {
    [ROLES.ESTUDIANTE]: [
      {
        target: '[data-tour="dashboard-hero"]',
        title: 'Bienvenido a tu Panel de Estudiante',
        content:
          'Aquí ves el resumen de tus secciones activas, accesos rápidos y tu botón para exportar tus notas en CSV o Excel.',
        icon: 'waving_hand',
      },
      {
        target: '[data-tour="sidebar-nav"]',
        title: 'Menú de navegación',
        content:
          'Muévete fácilmente entre tus Cursos, Evaluaciones y Tareas, Foros de Comunicación, Notificaciones y tu Perfil.',
        icon: 'menu_open',
      },
      {
        target: '[data-tour="dashboard-export-grades"]',
        title: 'Exportar notas de todas tus secciones',
        content:
          'Usa este botón en cualquier momento para descargar un archivo CSV o Excel (.xlsx) con todas tus calificaciones y promedios.',
        icon: 'download',
      },
      {
        target: '[data-tour="dashboard-courses"]',
        title: 'Tus secciones inscritas',
        content:
          'Filtra y busca tus asignaturas. Haz clic en "Abrir aula" para revisar tareas, materiales, anuncios y exportar notas de esa sección.',
        icon: 'school',
      },
      {
        target: '[data-tour="dashboard-student-aside"]',
        title: 'Mis Pendientes y Ficha Académica',
        content:
          'Revisa las tareas próximas a vencer ordenadas por fecha límite y consulta tus calificaciones publicadas al instante.',
        icon: 'event_upcoming',
      },
      {
        target: '[data-tour="tour-restart-btn"]',
        title: '¿Necesitas ver esta guía otra vez?',
        content:
          'Presiona el botón "Reiniciar tour" en la barra superior en cualquier página para volver a recorrer la guía interactiva.',
        icon: 'restart_alt',
      },
    ],
    [ROLES.DOCENTE]: [
      {
        target: '[data-tour="dashboard-hero"]',
        title: 'Bienvenido a tu Panel Docente',
        content:
          'Desde aquí accedes a tus secciones asignadas, creas tareas rápidamente y exportas las notas de todos tus estudiantes.',
        icon: 'school',
      },
      {
        target: '[data-tour="dashboard-export-grades"]',
        title: 'Exportar notas de todos tus alumnos',
        content:
          'Descarga en formato CSV o Excel (.xlsx) el consolidado de notas y estado de entrega de todos los estudiantes de tus secciones.',
        icon: 'download',
      },
      {
        target: '[data-tour="dashboard-courses"]',
        title: 'Tus secciones asignadas',
        content:
          'Visualiza únicamente las secciones donde estás asignado como docente. Ingresa a cada aula para gestionar tareas y materiales.',
        icon: 'menu_book',
      },
      {
        target: '[data-tour="dashboard-teacher-analytics"]',
        title: 'Analítica y alertas tempranas',
        content:
          'Monitorea entregas recibidas, promedio general, aprobados, estudiantes en riesgo y entregas en ventana tardía.',
        icon: 'monitoring',
      },
      {
        target: '[data-tour="sidebar-nav"]',
        title: 'Gestión completa en el menú',
        content:
          'Accede a Cursos y Secciones (CRUD), Evaluaciones con filtros de entregadas/no entregadas y Catálogo Académico.',
        icon: 'menu_open',
      },
      {
        target: '[data-tour="tour-restart-btn"]',
        title: 'Reiniciar guía cuando quieras',
        content:
          'Este botón te permite repetir el tour guiado en cualquier página de la plataforma.',
        icon: 'restart_alt',
      },
    ],
    [ROLES.ADMIN]: [
      {
        target: '[data-tour="dashboard-hero"]',
        title: 'Panel de Supervisión Administrativa',
        content:
          'Como Administrador supervisas todas las secciones, catálogos académicos, cuentas de usuario y reportes globales.',
        icon: 'admin_panel_settings',
      },
      {
        target: '[data-tour="dashboard-export-grades"]',
        title: 'Exportación global de notas',
        content:
          'Exporta en CSV o Excel (.xlsx) el reporte general de calificaciones de todas las secciones y estudiantes.',
        icon: 'download',
      },
      {
        target: '[data-tour="sidebar-management"]',
        title: 'Módulos de Gestión Institucional',
        content:
          'Desde aquí administras el Catálogo Académico (carreras, departamentos, períodos, asignaturas) y Usuarios y Perfiles.',
        icon: 'manage_accounts',
      },
      {
        target: '[data-tour="dashboard-courses"]',
        title: 'Directorio de Secciones',
        content:
          'Explora todas las secciones activas, consulta sus docentes asignados e ingresa a cualquier aula virtual.',
        icon: 'school',
      },
      {
        target: '[data-tour="tour-restart-btn"]',
        title: 'Reiniciar tour interactivo',
        content:
          'Haz clic aquí en cualquier vista para volver a abrir la guía paso a paso de esa página.',
        icon: 'restart_alt',
      },
    ],
  },

  cursos: {
    [ROLES.ESTUDIANTE]: [
      {
        target: '[data-tour="cursos-tabs"]',
        title: 'Tus Secciones e Inscripciones',
        content:
          'Alterna entre tus tarjetas de secciones activas y el detalle de tus inscripciones registradas.',
        icon: 'school',
      },
      {
        target: '[data-tour="cursos-grid"]',
        title: 'Ingresar al aula virtual',
        content:
          'Cada tarjeta muestra el docente asignado a la sección y el período académico. Pulsa "Abrir aula" para entrar.',
        icon: 'door_open',
      },
    ],
    [ROLES.DOCENTE]: [
      {
        target: '[data-tour="cursos-actions"]',
        title: 'Crear secciones e inscribir estudiantes',
        content:
          'Crea nuevas secciones (asignando el docente titular correspondiente) e inscribe estudiantes en tus ramos.',
        icon: 'add_circle',
      },
      {
        target: '[data-tour="cursos-filters"]',
        title: 'Filtrar secciones por estado',
        content:
          'Busca por asignatura o docente y filtra entre secciones Activas, Ocultas o Anuladas.',
        icon: 'filter_alt',
      },
      {
        target: '[data-tour="cursos-grid"]',
        title: 'CRUD completo en cada sección',
        content:
          'En cada tarjeta puedes Editar la sección y su docente asignado, Ocultarla/Mostrarla, Anularla/Reactivarla o Eliminarla.',
        icon: 'edit_note',
      },
    ],
    [ROLES.ADMIN]: [
      {
        target: '[data-tour="cursos-actions"]',
        title: 'Alta de secciones con docente asignado',
        content:
          'Al crear una sección debes asignar obligatoriamente al docente titular de la asignatura, y también puedes inscribir alumnos.',
        icon: 'person_add',
      },
      {
        target: '[data-tour="cursos-filters"]',
        title: 'Control de estado de secciones',
        content:
          'Filtra rápidamente secciones activas, ocultas para estudiantes o anuladas por gestión académica.',
        icon: 'filter_alt',
      },
      {
        target: '[data-tour="cursos-grid"]',
        title: 'Editar, ocultar, anular o eliminar',
        content:
          'Cada sección dispone de controles rápidos para reasignar docente, editar número/período, ocultar, anular o eliminar.',
        icon: 'tune',
      },
    ],
  },

  curso_detalle: {
    [ROLES.ESTUDIANTE]: [
      {
        target: '[data-tour="section-export-grades"]',
        title: 'Exportar notas de esta sección',
        content:
          'Descarga en CSV o Excel (.xlsx) únicamente tus calificaciones y estado de tareas de esta sección.',
        icon: 'download',
      },
      {
        target: '[data-tour="section-tabs"]',
        title: 'Pestañas del aula virtual',
        content:
          'Navega entre Tareas evaluadas, Materiales de estudio, Anuncios del docente y Foros de debate.',
        icon: 'tab',
      },
      {
        target: '[data-tour="section-content"]',
        title: 'Entregas y filtros de estado',
        content:
          'Sube borradores, envía entregas definitivas y filtra tus tareas entregadas y no entregadas dentro de esta sección.',
        icon: 'assignment_turned_in',
      },
    ],
    [ROLES.DOCENTE]: [
      {
        target: '[data-tour="section-export-grades"]',
        title: 'Exportar notas de todos los alumnos de la sección',
        content:
          'Genera un archivo CSV o Excel (.xlsx) con las notas y promedios de todos los estudiantes inscritos en esta sección.',
        icon: 'download',
      },
      {
        target: '[data-tour="section-tabs"]',
        title: 'Gestión integral de tu aula',
        content:
          'Administra Tareas (crear, editar, ocultar, anular), sube Materiales, publica Anuncios y abre Foros.',
        icon: 'dashboard_customize',
      },
      {
        target: '[data-tour="section-content"]',
        title: 'Seguimiento de entregadas y no entregadas',
        content:
          'Filtra rápidamente qué estudiantes ya entregaron y quiénes aún no han entregado cada actividad.',
        icon: 'fact_check',
      },
    ],
    [ROLES.ADMIN]: [
      {
        target: '[data-tour="section-export-grades"]',
        title: 'Exportación de notas de la sección',
        content:
          'Descarga en CSV o Excel (.xlsx) el acta completa de notas de todos los estudiantes inscritos en esta sección.',
        icon: 'download',
      },
      {
        target: '[data-tour="section-tabs"]',
        title: 'Supervisión del aula virtual',
        content:
          'Revisa y administra tareas, materiales, anuncios y foros de la sección.',
        icon: 'visibility',
      },
    ],
  },

  evaluaciones: {
    [ROLES.ESTUDIANTE]: [
      {
        target: '[data-tour="eval-section-select"]',
        title: 'Selecciona una sección',
        content:
          'Cambia de sección para consultar tus tareas asignadas y tus entregas correspondientes.',
        icon: 'filter_alt',
      },
      {
        target: '[data-tour="eval-tasks-filters"]',
        title: 'Filtra tareas entregadas y no entregadas',
        content:
          'Usa estos filtros para separar rápidamente las actividades que ya entregaste de las que aún tienes pendientes.',
        icon: 'checklist',
      },
      {
        target: '[data-tour="eval-seguimiento"]',
        title: 'Resumen de entregas y calificaciones',
        content:
          'Consulta el estado detallado de cada tarea (Entregada, Borrador, No entregada o Calificada) con su nota y retroalimentación.',
        icon: 'grading',
      },
    ],
    [ROLES.DOCENTE]: [
      {
        target: '[data-tour="eval-section-select"]',
        title: 'Selector de sección y exportación',
        content:
          'Elige la sección que deseas evaluar y exporta sus notas en CSV o Excel si lo necesitas.',
        icon: 'filter_alt',
      },
      {
        target: '[data-tour="eval-create-form"]',
        title: 'Publicar nueva tarea con rúbrica',
        content:
          'Configura instrucciones, fechas, puntaje máximo, rúbrica interactiva y política de entregas tardías.',
        icon: 'add_task',
      },
      {
        target: '[data-tour="eval-tasks-filters"]',
        title: 'CRUD y filtros de tareas',
        content:
          'Filtra tareas activas, ocultas o anuladas y usa los botones en cada tarjeta para Editar, Ocultar, Anular o Eliminar.',
        icon: 'edit_square',
      },
      {
        target: '[data-tour="eval-seguimiento"]',
        title: 'Consulta de Entregadas y No Entregadas',
        content:
          'Filtra por alumno, tarea y estado para detectar de inmediato quién entregó, quién está en borrador y quién no ha entregado.',
        icon: 'fact_check',
      },
    ],
    [ROLES.ADMIN]: [
      {
        target: '[data-tour="eval-section-select"]',
        title: 'Evaluaciones por sección',
        content:
          'Selecciona cualquier sección del sistema para revisar o administrar sus tareas y entregas.',
        icon: 'filter_alt',
      },
      {
        target: '[data-tour="eval-tasks-filters"]',
        title: 'Control de tareas (editar, ocultar, anular)',
        content:
          'Filtra y gestiona la visibilidad o anulación de tareas de la sección seleccionada.',
        icon: 'rule',
      },
      {
        target: '[data-tour="eval-seguimiento"]',
        title: 'Reporte de entregadas y no entregadas',
        content:
          'Consulta el cumplimiento de entregas de cada estudiante con filtros por estado y búsqueda.',
        icon: 'analytics',
      },
    ],
  },

  comunicacion: {
    [ROLES.ESTUDIANTE]: [
      {
        target: '[data-tour="comunicacion-tabs"]',
        title: 'Foros, Anuncios y Mensajes Directos',
        content:
          'Participa en los foros de debate de tus secciones, revisa los anuncios oficiales y envía mensajes directos cifrados.',
        icon: 'forum',
      },
    ],
    [ROLES.DOCENTE]: [
      {
        target: '[data-tour="comunicacion-tabs"]',
        title: 'Comunicación con tus secciones',
        content:
          'Modera foros de debate, consulta anuncios publicados y comunícate por mensajería directa con tus alumnos.',
        icon: 'campaign',
      },
    ],
    [ROLES.ADMIN]: [
      {
        target: '[data-tour="comunicacion-tabs"]',
        title: 'Centro de Comunicación',
        content:
          'Supervisa foros, anuncios globales o de sección y mensajería directa cifrada.',
        icon: 'forum',
      },
    ],
  },

  notificaciones: {
    [ROLES.ESTUDIANTE]: [
      {
        target: '[data-tour="notificaciones-filters"]',
        title: 'Centro de Notificaciones en tiempo real',
        content:
          'Filtra avisos leídos o sin leer y por categoría (evaluaciones, comunicación) para no perder ninguna actualización.',
        icon: 'notifications_active',
      },
    ],
    [ROLES.DOCENTE]: [
      {
        target: '[data-tour="notificaciones-filters"]',
        title: 'Alertas y eventos docentes',
        content:
          'Revisa respuestas en foros, mensajes directos y eventos relevantes de tus secciones.',
        icon: 'notifications_active',
      },
    ],
    [ROLES.ADMIN]: [
      {
        target: '[data-tour="notificaciones-filters"]',
        title: 'Historial de notificaciones',
        content:
          'Filtra notificaciones por tipo o lectura y márcalas todas como leídas con un clic.',
        icon: 'notifications',
      },
    ],
  },

  perfil: {
    [ROLES.ESTUDIANTE]: [
      {
        target: '[data-tour="perfil-card"]',
        title: 'Tu perfil institucional',
        content:
          'Verifica tus datos de cuenta, RUT, correo institucional y sincroniza tu información cuando lo necesites.',
        icon: 'person',
      },
    ],
    [ROLES.DOCENTE]: [
      {
        target: '[data-tour="perfil-card"]',
        title: 'Tu perfil docente',
        content:
          'Revisa los datos verificados de tu cuenta institucional y rol asignado.',
        icon: 'badge',
      },
    ],
    [ROLES.ADMIN]: [
      {
        target: '[data-tour="perfil-card"]',
        title: 'Perfil de Administrador',
        content:
          'Consulta tu identidad verificada y sincroniza tu sesión desde el servidor.',
        icon: 'verified_user',
      },
    ],
  },

  gestion_academico: {
    [ROLES.DOCENTE]: [
      {
        target: '[data-tour="catalogo-tabs"]',
        title: 'Catálogo Académico',
        content:
          'Consulta o registra carreras, departamentos, períodos académicos y asignaturas disponibles para tus secciones.',
        icon: 'account_tree',
      },
    ],
    [ROLES.ADMIN]: [
      {
        target: '[data-tour="catalogo-tabs"]',
        title: 'Administración del Catálogo Académico',
        content:
          'Gestiona la estructura base: Carreras, Departamentos, Períodos Académicos y Asignaturas antes de abrir secciones.',
        icon: 'account_tree',
      },
    ],
  },

  gestion_usuarios: {
    [ROLES.ADMIN]: [
      {
        target: '[data-tour="usuarios-tabs"]',
        title: 'Directorio de Usuarios y Perfiles',
        content:
          'Crea cuentas institucionales y vincula sus perfiles de Estudiante o Docente para habilitarlos en secciones.',
        icon: 'manage_accounts',
      },
      {
        target: '[data-tour="usuarios-filters"]',
        title: 'Consultas con filtros para usuarios',
        content:
          'Filtra cuentas por búsqueda (nombre, RUT o correo), rol, estado activo/inactivo y si cuentan con perfil académico.',
        icon: 'filter_list',
      },
      {
        target: '[data-tour="usuarios-create-form"]',
        title: 'Registrar nuevos usuarios',
        content:
          'Crea cuentas asignando RUT, correo institucional, contraseña y rol. Luego vincúlalas en la pestaña de Perfiles.',
        icon: 'person_add',
      },
    ],
  },
}

export function getTourStepsForRoleAndPage(roleCode, pageKey) {
  const pageConfig = TOUR_STEPS_BY_PAGE[pageKey]
  if (!pageConfig) return []
  return (
    pageConfig[roleCode] ||
    pageConfig[ROLES.ESTUDIANTE] ||
    Object.values(pageConfig)[0] ||
    []
  )
}
