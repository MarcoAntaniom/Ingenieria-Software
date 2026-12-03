import api from '../../services/api'
import { unwrapList } from '../../lib/apiClient'

export async function fetchNotificaciones(params = {}) {
  const { data } = await api.get('notificaciones/', { params })
  return unwrapList(data)
}

export async function fetchTiposNotificacion() {
  const { data } = await api.get('notificaciones/tipos/')
  return unwrapList(data).results
}

export async function fetchContadorNoLeidas() {
  const { data } = await api.get('notificaciones/no-leidas/contador/')
  return Number(data?.no_leidas ?? 0)
}

export async function marcarLeida(id) {
  const { data } = await api.post(`notificaciones/${id}/leer/`)
  return data
}

// "leer todas" responde 204 sin cuerpo.
export async function marcarTodasLeidas() {
  await api.post('notificaciones/leer-todas/')
}
