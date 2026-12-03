// Normalización de respuestas y errores de la API (DRF + sobres { mensaje, datos }).
export function unwrapList(data) {
  const body = data?.datos ?? data
  if (Array.isArray(body)) return { results: body, count: body.length, next: null, previous: null }
  if (body && Array.isArray(body.results)) {
    return {
      results: body.results,
      count: body.count ?? body.results.length,
      next: body.next ?? null,
      previous: body.previous ?? null,
    }
  }
  return { results: [], count: 0, next: null, previous: null }
}

export function unwrapObject(data) {
  return data?.datos ?? data
}

const STATUS_MESSAGES = {
  401: 'Tu sesión expiró. Inicia sesión nuevamente.',
  403: 'No tienes permiso para realizar esta acción.',
  404: 'El recurso solicitado no existe o ya no está disponible.',
  409: 'La operación entra en conflicto con el estado actual. Actualiza e inténtalo de nuevo.',
  413: 'El archivo supera el tamaño máximo permitido.',
  429: 'Demasiadas solicitudes. Espera un momento antes de reintentar.',
}

function firstString(value) {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) return value.map(firstString).find(Boolean) || null
  if (value && typeof value === 'object') return Object.values(value).map(firstString).find(Boolean) || null
  return null
}

export function normalizeApiError(error) {
  const status = error?.response?.status ?? 0
  const data = error?.response?.data
  let kind = 'unknown'
  if (!error?.response) kind = 'network'
  else if (status === 400) kind = 'validation'
  else if (status === 401) kind = 'session'
  else if (status === 403) kind = 'permission'
  else if (status === 404) kind = 'not_found'
  else if (status === 409) kind = 'conflict'
  else if (status === 413) kind = 'too_large'
  else if (status === 429) kind = 'rate_limit'
  else if (status >= 500) kind = 'server'

  const fieldErrors =
    data && typeof data === 'object' && !Array.isArray(data)
      ? Object.fromEntries(
          Object.entries(data)
            .filter(([key]) => !['detail', 'error', 'mensaje', 'message'].includes(key))
            .map(([key, value]) => [key, firstString(value)])
            .filter(([, value]) => value),
        )
      : {}

  const message =
    firstString(data?.error) ||
    firstString(data?.detail) ||
    firstString(data?.mensaje) ||
    firstString(data?.message) ||
    STATUS_MESSAGES[status] ||
    (kind === 'network'
      ? 'No fue posible conectar con el servidor. Verifica tu conexión.'
      : kind === 'server'
        ? 'El servidor tuvo un problema. Inténtalo más tarde.'
        : firstString(fieldErrors) || 'Ocurrió un error inesperado.')

  return { status, kind, message, fieldErrors }
}
