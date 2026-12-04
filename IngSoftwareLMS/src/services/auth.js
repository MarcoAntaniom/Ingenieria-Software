import axios from 'axios'
import api from './api'
import { formatApiError } from '../shared/lib/errorMessages'
import {
  clearSession,
  getAccessToken,
  getRefreshToken,
  saveSession,
} from './session'

export async function loginWithCredentials(email, password) {
  try {
    const { data } = await api.post('usuarios/login/', {
      correo_institucional: email.trim(),
      password,
    })

    const payload = data?.datos || data
    const access = payload?.access
    const refresh = payload?.refresh

    if (
      typeof access !== 'string' ||
      !access ||
      typeof refresh !== 'string' ||
      !refresh
    ) {
      throw new Error(
        'La respuesta del servidor no contiene los tokens de sesión requeridos.',
      )
    }

    const returnedUser = payload?.usuario ?? payload?.user
    const user =
      returnedUser && typeof returnedUser === 'object' && !Array.isArray(returnedUser)
        ? returnedUser
        : { correo_institucional: email.trim() }

    saveSession({ access: access, refresh: refresh, user })
    return user
  } catch (error) {
    clearSession()
    if (error instanceof Error && !axios.isAxiosError(error)) {
      throw error
    }

    if (axios.isAxiosError(error)) {
      const clearMessage = formatApiError(
        error,
        'No se pudo iniciar sesión. Verifica tu correo institucional y contraseña.',
      )
      throw new Error(clearMessage, { cause: error })
    }

    throw new Error('No se pudo iniciar sesión. Inténtalo de nuevo.', {
      cause: error,
    })
  }
}

export function logout() {
  const refresh = getRefreshToken()
  const access = getAccessToken()
  if (!refresh || !access) {
    clearSession()
    return Promise.resolve()
  }

  return api
    .post('usuarios/logout/', { refresh })
    .finally(() => clearSession())
}
