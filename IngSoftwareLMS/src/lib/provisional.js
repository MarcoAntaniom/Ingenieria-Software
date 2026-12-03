// MODO PROVISORIO DE PRUEBAS: cuando la API falla (red, 404, 5xx) o no existe el endpoint,
// las pantallas caen a datos ficticios y lo informan con un aviso visible.
// Para desactivarlo: VITE_USE_MOCK=false en IngSoftwareLMS/.env
export const MOCK_ENABLED = import.meta.env.VITE_USE_MOCK !== 'false'

const FALLBACK_KINDS = new Set(['network', 'not_found', 'server', 'unknown'])

import { normalizeApiError } from './apiClient'

export async function withMockFallback(fetcher, mockFactory) {
  try {
    return { data: await fetcher(), isMock: false }
  } catch (error) {
    const info = normalizeApiError(error)
    if (MOCK_ENABLED && FALLBACK_KINDS.has(info.kind)) {
      return { data: await mockFactory(), isMock: true, mockReason: info.message }
    }
    throw error
  }
}
