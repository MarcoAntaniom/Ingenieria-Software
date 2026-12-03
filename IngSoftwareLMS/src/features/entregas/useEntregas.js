import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '../../contexts/auth-context'
import { normalizeApiError } from '../../lib/apiClient'
import { withMockFallback } from '../../lib/provisional'
import {
  fetchEntregas,
  fetchPendientes,
  fetchTarea,
  postBorrador,
  postConfirmarEnvio,
} from './api'
import {
  mockConfirmarEnvio,
  mockEntregas,
  mockGuardarBorrador,
  mockPendientes,
  mockTarea,
} from './mock'

export const PENDIENTES_KEY = ['entregas', 'pendientes']
export const ENTREGAS_KEY = ['entregas', 'mias']
export const COMPROBANTES_KEY = ['entregas', 'comprobantes']

export function usePendientes() {
  const { isAuthenticated } = useAuth()
  return useQuery({
    queryKey: PENDIENTES_KEY,
    enabled: isAuthenticated,
    queryFn: () => withMockFallback(fetchPendientes, mockPendientes),
  })
}

export function useMisEntregas() {
  const { isAuthenticated } = useAuth()
  return useQuery({
    queryKey: ENTREGAS_KEY,
    enabled: isAuthenticated,
    queryFn: () => withMockFallback(fetchEntregas, mockEntregas),
  })
}

// Une pendientes (sin envío definitivo) con entregas propias (borradores/enviadas).
export function useTareasEstudiante() {
  const pendientes = usePendientes()
  const entregas = useMisEntregas()

  const rows = useMemo(() => {
    const map = new Map()
    for (const p of pendientes.data?.data || []) {
      map.set(p.tarea_id, {
        id: p.tarea_id,
        titulo: p.titulo,
        descripcion: p.descripcion,
        fechaCierre: p.fecha_cierre,
        permiteAtrasados: p.permite_atrasados,
        curso: p.curso || null,
        estado: 'PENDIENTE',
        entregaId: null,
      })
    }
    for (const e of entregas.data?.data || []) {
      const det = e.tarea_detalles || {}
      const prev = map.get(e.tarea) || {}
      map.set(e.tarea, {
        id: e.tarea,
        titulo: det.titulo || prev.titulo || `Tarea ${e.tarea}`,
        descripcion: det.descripcion ?? prev.descripcion ?? '',
        fechaCierre: det.fecha_cierre || prev.fechaCierre || null,
        permiteAtrasados: det.permite_atrasados ?? prev.permiteAtrasados ?? false,
        curso: det.curso || prev.curso || null,
        estado: e.estado,
        entregaId: e.id,
        archivo: e.archivo || null,
        comentario: e.comentario_estudiante || '',
        enviadoEn: e.fecha_envio_definitivo || null,
        fueraDePlazo: Boolean(e.es_fuera_de_plazo),
      })
    }
    return [...map.values()].sort(
      (a, b) => new Date(a.fechaCierre || 8.64e15) - new Date(b.fechaCierre || 8.64e15),
    )
  }, [pendientes.data, entregas.data])

  return {
    rows,
    isLoading: pendientes.isLoading || entregas.isLoading,
    error: pendientes.error || entregas.error ? normalizeApiError(pendientes.error || entregas.error) : null,
    isMock: Boolean(pendientes.data?.isMock || entregas.data?.isMock),
    mockReason: pendientes.data?.mockReason || entregas.data?.mockReason,
    refetch: () => Promise.all([pendientes.refetch(), entregas.refetch()]),
  }
}

export function useTarea(id) {
  return useQuery({
    queryKey: ['tarea', String(id)],
    enabled: Boolean(id),
    queryFn: () =>
      withMockFallback(
        () => fetchTarea(id),
        () => {
          const t = mockTarea(id)
          if (!t) throw Object.assign(new Error('not found'), { response: { status: 404, data: {} } })
          return t
        },
      ),
  })
}

function invalidateEntregas(queryClient) {
  queryClient.invalidateQueries({ queryKey: ['entregas'] })
}

export function useGuardarBorrador() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload) => {
      const result = await withMockFallback(
        () => postBorrador(payload),
        () => mockGuardarBorrador(payload),
      )
      return result
    },
    onSuccess: ({ isMock }) => {
      toast.success(isMock ? 'Borrador guardado (simulado, modo de pruebas).' : 'Borrador guardado.')
      invalidateEntregas(queryClient)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })
}

export function useConfirmarEnvio() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (entregaId) =>
      withMockFallback(
        () => postConfirmarEnvio(entregaId),
        () => mockConfirmarEnvio(entregaId),
      ),
    onSuccess: ({ data, isMock }) => {
      const receipt = data?.comprobante
      if (receipt?.id_entrega != null) {
        queryClient.setQueryData([...COMPROBANTES_KEY, String(receipt.id_entrega)], { ...receipt, isMock })
      }
      toast.success(data?.mensaje || 'Entrega realizada.')
      invalidateEntregas(queryClient)
    },
    onError: (error) => toast.error(normalizeApiError(error).message),
  })
}
