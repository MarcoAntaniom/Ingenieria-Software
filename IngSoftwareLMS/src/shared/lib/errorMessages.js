import axios from 'axios'

const FIELD_LABELS = {
  rut: 'RUT',
  nombres: 'Nombres',
  apellidos: 'Apellidos',
  correo_institucional: 'Correo institucional',
  password: 'Contraseña',
  password_hash: 'Contraseña',
  rol: 'Rol',
  rol_id: 'Rol',
  activo: 'Estado activo',
  usuario: 'Usuario',
  carrera: 'Carrera',
  carrera_id: 'Carrera',
  departamento: 'Departamento',
  departamento_id: 'Departamento',
  nivel: 'Nivel',
  anio_ingreso: 'Año de ingreso',
  especialidad: 'Especialidad',
  codigo: 'Código',
  nombre: 'Nombre',
  nombre_carrera: 'Nombre de carrera',
  fecha_inicio: 'Fecha de inicio',
  fecha_fin: 'Fecha de término',
  asignatura: 'Asignatura',
  asignatura_id: 'Asignatura',
  periodo_academico: 'Período académico',
  periodo_academico_id: 'Período académico',
  numero_seccion: 'Número de sección',
  seccion: 'Sección',
  seccion_id: 'Sección',
  docente: 'Docente',
  docente_id: 'Docente titular',
  docentes_ids: 'Docentes',
  estudiante: 'Estudiante',
  estudiante_id: 'Estudiante',
  estado: 'Estado',
  estado_id: 'Estado',
  titulo: 'Título',
  instrucciones: 'Instrucciones',
  descripcion: 'Descripción',
  fecha_apertura: 'Fecha de apertura',
  fecha_limite: 'Fecha límite',
  puntaje_maximo: 'Puntaje máximo',
  rubrica: 'Rúbrica',
  nota_final: 'Nota final',
  observaciones_generales: 'Observaciones',
  archivo: 'Archivo',
  contenido: 'Contenido',
  motivo_anulacion: 'Motivo de anulación',
  non_field_errors: '',
  detail: '',
}

const HTTP_STATUS_MESSAGES = {
  400: 'Revisa los datos ingresados: algunos campos no son válidos o están incompletos.',
  401: 'Tu sesión expiró o las credenciales no son válidas. Inicia sesión nuevamente.',
  403: 'No tienes permisos suficientes para realizar esta acción.',
  404: 'El recurso solicitado no existe o ya fue eliminado.',
  405: 'Esta operación no está permitida sobre el recurso solicitado.',
  409: 'No se pudo completar la acción por un conflicto con registros existentes.',
  413: 'El archivo seleccionado excede el tamaño máximo permitido.',
  422: 'Los datos enviados no cumplen con las validaciones requeridas.',
  429: 'Has realizado demasiadas solicitudes. Espera unos segundos e inténtalo de nuevo.',
  500: 'Ocurrió un problema interno en el servidor. Inténtalo nuevamente en unos momentos.',
  502: 'El servidor no respondió correctamente. Inténtalo nuevamente en unos momentos.',
  503: 'El servicio no está disponible temporalmente. Inténtalo en unos minutos.',
  504: 'El servidor tardó demasiado en responder. Inténtalo nuevamente.',
}

const GENERIC_WRAPPERS = new Set([
  'error al crear la tarea.',
  'error al crear el usuario',
  'error al actualizar el usuario',
  'error al iniciar sesión',
  'error al crear el perfil del estudiante',
  'error al crear el perfil del docente',
])

function isHtmlPayload(text) {
  const sample = text.trim().slice(0, 120).toLowerCase()
  return (
    sample.startsWith('<!doctype') ||
    sample.startsWith('<html') ||
    sample.includes('<body') ||
    sample.includes('<title>')
  )
}

export function translateErrorText(raw) {
  if (typeof raw !== 'string') return ''
  const clean = raw.trim()
  if (!clean || isHtmlPayload(clean)) return ''

  const lower = clean.toLowerCase()
  if (lower === 'authentication credentials were not provided.') {
    return 'Debes iniciar sesión para continuar.'
  }
  if (lower === 'you do not have permission to perform this action.') {
    return 'No tienes permisos para realizar esta acción.'
  }
  if (lower === 'not found.') {
    return 'El recurso solicitado no existe o no tienes acceso a él.'
  }
  if (lower === 'this field is required.') {
    return 'Este campo es obligatorio.'
  }
  if (lower === 'this field may not be blank.' || lower === 'this field may not be null.') {
    return 'Este campo no puede quedar vacío.'
  }
  if (lower === 'enter a valid email address.') {
    return 'Ingresa un correo electrónico válido.'
  }
  if (lower === 'a valid integer is required.' || lower === 'a valid number is required.') {
    return 'Ingresa un valor numérico válido.'
  }
  if (lower.includes('must make a unique set')) {
    if (lower.includes('asignatura') && lower.includes('numero_seccion')) {
      return 'Ya existe una sección con ese número para la misma asignatura y período.'
    }
    if (lower.includes('seccion') && lower.includes('estudiante')) {
      return 'Este estudiante ya está inscrito en la sección seleccionada.'
    }
    if (lower.includes('seccion') && lower.includes('docente')) {
      return 'Este docente ya está asignado a esta sección.'
    }
    return 'Ya existe un registro con esa misma combinación de datos.'
  }
  if (lower.includes('already exists')) {
    return 'Ya existe un registro con este valor.'
  }
  if (lower.includes('invalid pk') && lower.includes('does not exist')) {
    return 'El elemento seleccionado no existe o fue eliminado.'
  }
  if (lower.includes('datetime has wrong format')) {
    return 'El formato de fecha y hora no es válido.'
  }
  if (lower.includes('network error')) {
    return 'No hay conexión con el servidor. Verifica tu red e inténtalo nuevamente.'
  }

  return clean
}

function formatFieldErrorMap(obj) {
  if (!obj || typeof obj !== 'object') return ''
  const parts = []

  for (const [key, value] of Object.entries(obj)) {
    if (['codigo', 'status', 'status_code'].includes(key)) continue
    const label = FIELD_LABELS[key] ?? key.replace(/_/g, ' ')
    const items = Array.isArray(value) ? value : [value]

    for (const item of items) {
      if (typeof item === 'string') {
        const translated = translateErrorText(item)
        if (translated) {
          parts.push(label ? `${label}: ${translated}` : translated)
        }
      } else if (item && typeof item === 'object') {
        const nested = formatFieldErrorMap(item)
        if (nested) {
          parts.push(label ? `${label}: ${nested}` : nested)
        }
      }
    }
  }

  return [...new Set(parts)].join(' · ')
}

export function formatServerPayload(data, statusCode, fallbackMessage) {
  if (typeof data === 'string') {
    const translated = translateErrorText(data)
    if (translated) return translated
    return HTTP_STATUS_MESSAGES[statusCode] || fallbackMessage
  }

  if (data && typeof data === 'object') {
    const detailFromErrorObj =
      data.error && typeof data.error === 'object'
        ? formatFieldErrorMap(data.error)
        : typeof data.error === 'string'
          ? translateErrorText(data.error)
          : ''

    const detailFromErroresObj =
      data.errores && typeof data.errores === 'object'
        ? formatFieldErrorMap(data.errores)
        : ''

    const primaryMensaje =
      typeof data.mensaje === 'string' ? translateErrorText(data.mensaje) : ''
    const primaryDetail =
      typeof data.detail === 'string' ? translateErrorText(data.detail) : ''
    const primaryMessage =
      typeof data.message === 'string' ? translateErrorText(data.message) : ''

    const nestedDetails = detailFromErrorObj || detailFromErroresObj

    if (
      primaryMensaje &&
      !GENERIC_WRAPPERS.has(primaryMensaje.toLowerCase())
    ) {
      if (
        nestedDetails &&
        !primaryMensaje.toLowerCase().includes(nestedDetails.toLowerCase())
      ) {
        return `${primaryMensaje} (${nestedDetails})`
      }
      return primaryMensaje
    }

    if (nestedDetails) return nestedDetails
    if (primaryDetail) return primaryDetail
    if (primaryMessage) return primaryMessage
    if (primaryMensaje) return primaryMensaje

    const topLevelFields = formatFieldErrorMap(data)
    if (topLevelFields) return topLevelFields
  }

  return HTTP_STATUS_MESSAGES[statusCode] || fallbackMessage
}

export function formatApiError(
  error,
  fallbackMessage = 'Ocurrió un error al procesar la solicitud.',
) {
  if (!error) return fallbackMessage

  if (axios.isAxiosError(error)) {
    if (error.code === 'ECONNABORTED') {
      return 'La solicitud tardó demasiado en responder. Verifica tu conexión e inténtalo nuevamente.'
    }
    if (!error.response) {
      return 'No se pudo conectar con el servidor. Verifica tu conexión a internet o que el backend esté en ejecución.'
    }

    const { status, data } = error.response
    return formatServerPayload(data, status, fallbackMessage)
  }

  if (error instanceof Error && error.message) {
    return translateErrorText(error.message) || fallbackMessage
  }

  return fallbackMessage
}

/**
 * Extrae mensajes claros incluso cuando la petición usó `responseType: 'blob'`
 * (por ejemplo, al exportar archivos CSV o Excel).
 */
export async function extractBlobApiError(
  error,
  fallbackMessage = 'No se pudo generar el archivo solicitado.',
) {
  if (
    axios.isAxiosError(error) &&
    error.response?.data instanceof Blob
  ) {
    try {
      const text = await error.response.data.text()
      try {
        const parsed = JSON.parse(text)
        return formatServerPayload(parsed, error.response.status, fallbackMessage)
      } catch {
        return formatServerPayload(text, error.response.status, fallbackMessage)
      }
    } catch {
      return HTTP_STATUS_MESSAGES[error.response.status] || fallbackMessage
    }
  }
  return formatApiError(error, fallbackMessage)
}
