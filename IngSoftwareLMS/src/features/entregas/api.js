import api from '../../services/api'
import { unwrapList, unwrapObject } from '../../lib/apiClient'

export async function fetchPendientes() {
  const { data } = await api.get('academico/entregas-tareas/mis-pendientes/')
  return unwrapList(data).results
}

export async function fetchEntregas() {
  const { data } = await api.get('academico/entregas-tareas/')
  return unwrapList(data).results
}

export async function fetchTarea(id) {
  const { data } = await api.get(`academico/tareas/${id}/`)
  return unwrapObject(data)
}

export async function postBorrador({ tarea, archivo, comentario, onProgress, signal }) {
  const form = new FormData()
  form.append('tarea', String(tarea))
  if (archivo) form.append('archivo', archivo)
  form.append('comentario_estudiante', comentario || '')
  const { data } = await api.post('academico/entregas-tareas/guardar-borrador/', form, {
    signal,
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (e) => {
      if (onProgress && e.total) onProgress(Math.round((e.loaded / e.total) * 100))
    },
  })
  return unwrapObject(data)
}

export async function postConfirmarEnvio(entregaId) {
  const { data } = await api.post(`academico/entregas-tareas/${entregaId}/confirmar-envio/`)
  return data
}
