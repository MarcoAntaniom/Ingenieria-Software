import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '../../contexts/auth-context'
import { normalizeApiError } from '../../lib/apiClient'
import { withMockFallback } from '../../lib/provisional'
import { fetchEstadoEntregas, fetchMisSecciones, fetchTarea, fetchTareas, patchTarea, postTarea, removeTarea } from './api'
import {
  mockActualizarTarea,
  mockCrearTarea,
  mockEliminarTarea,
  mockEstadoEntregas,
  mockSecciones,
  mockTarea,
  mockTareas,
} from './mock'

export const useMisSecciones = () => {
  const { isAuthenticated } = useAuth()
  return useQuery({
    queryKey: ['secciones', 'mias'],
    enabled: isAuthenticated,
    queryFn: () => withMockFallback(fetchMisSecciones, mockSecciones),
  })
}

export const useTareasDocente = () => {
  const { isAuthenticated } = useAuth()
  return useQuery({
    queryKey: ['tareas', 'lista'],
    enabled: isAuthenticated,
    queryFn: () => withMockFallback(fetchTareas, mockTareas),
  })
}

export const useTareaDocente = (id) =>
  useQuery({
    queryKey: ['tareas', 'detalle', String(id)],
    enabled: Boolean(id),
    queryFn: () => withMockFallback(() => fetchTarea(id), () => mockTarea(id)),
  })

export function useGuardarTarea(id) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (payload) =>
      id
        ? withMockFallback(() => patchTarea(id, payload), () => mockActualizarTarea(id, payload))
        : withMockFallback(() => postTarea(payload), () => mockCrearTarea(payload)),
    onSuccess: ({ isMock }) => {
      toast.success(
        `${id ? 'Tarea actualizada' : 'Tarea publicada'}${isMock ? ' (simulado, modo de pruebas)' : ''}.`,
      )
      queryClient.invalidateQueries({ queryKey: ['tareas'] })
      queryClient.invalidateQueries({ queryKey: ['entregas'] })
    },
    // Los errores por campo los muestra el formulario; el toast cubre el resto.
    onError: (error) => {
      const info = normalizeApiError(error)
      if (info.kind !== 'validation') toast.error(info.message)
    },
  })
}

export function useEliminarTarea() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id) => withMockFallback(() => removeTarea(id), () => mockEliminarTarea(id)),
    onSuccess: ({ isMock }) => {
      toast.success(`Tarea eliminada${isMock ? ' (simulado, modo de pruebas)' : ''}.`)
      queryClient.invalidateQueries({ queryKey: ['tareas'] })
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })
}

export const useEstadoEntregas = (id, estado) =>
  useQuery({
    queryKey: ['tareas', 'estado-entregas', String(id), estado || 'todas'],
    enabled: Boolean(id),
    queryFn: () => withMockFallback(() => fetchEstadoEntregas(id, estado), () => mockEstadoEntregas(id)),
  })
