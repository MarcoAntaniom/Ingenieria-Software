import { formatApiError } from './errorMessages'

/**
 * Normaliza respuestas del backend Django REST Framework:
 * - Paginación estándar DRF: `{ count, next, previous, results: [...] }`
 * - Envoltorio personalizado: `{ mensaje, datos: [...] }`
 * - Arreglos directos: `[...]`
 */
export function unwrapListResponse(payload) {
  if (Array.isArray(payload)) {
    return {
      items: payload,
      count: payload.length,
      next: null,
      previous: null,
    }
  }

  if (payload && typeof payload === 'object') {
    if (Array.isArray(payload.results)) {
      return {
        items: payload.results,
        count: typeof payload.count === 'number' ? payload.count : payload.results.length,
        next: payload.next ?? null,
        previous: payload.previous ?? null,
      }
    }

    if (Array.isArray(payload.datos)) {
      return {
        items: payload.datos,
        count: payload.datos.length,
        next: null,
        previous: null,
      }
    }
  }

  return {
    items: [],
    count: 0,
    next: null,
    previous: null,
  }
}

export function unwrapEntityResponse(payload) {
  if (!payload || typeof payload !== 'object') return payload
  if (payload.datos && typeof payload.datos === 'object' && !Array.isArray(payload.datos)) {
    return payload.datos
  }
  return payload
}

export function extractApiError(error, fallbackMessage = 'Ocurrió un error al procesar la solicitud.') {
  return formatApiError(error, fallbackMessage)
}
