import api from '../../services/api'
import { unwrapList, unwrapObject } from '../../lib/apiClient'

export async function fetchMisSecciones() {
  const { data } = await api.get('academico/secciones/mias/')
  return unwrapList(data).results
}

export async function fetchTareas(params = {}) {
  const { data } = await api.get('academico/tareas/', { params })
  return unwrapList(data).results
}

export async function fetchTarea(id) {
  const { data } = await api.get(`academico/tareas/${id}/`)
  return unwrapObject(data)
}

export async function postTarea(payload) {
  const { data } = await api.post('academico/tareas/', payload)
  return unwrapObject(data)
}

export async function patchTarea(id, payload) {
  const { data } = await api.patch(`academico/tareas/${id}/`, payload)
  return unwrapObject(data)
}

export async function removeTarea(id) {
  await api.delete(`academico/tareas/${id}/`)
}

// Docente/admin: estudiantes de la seccion que entregaron (o no) la tarea. estado: 'entregada' | 'no_entregada'.
export async function fetchEstadoEntregas(id, estado) {
  const { data } = await api.get(`academico/tareas/${id}/estado-entregas/`, { params: estado ? { estado } : {} })
  return unwrapObject(data)
}
