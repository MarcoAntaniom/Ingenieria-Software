import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { queryKeys } from '../../../shared/lib/queryKeys'
import { extractApiError } from '../../../shared/lib/pagination'
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '../../../shared/components/ui/StateViews'
import { fetchSeguimientoEntregas } from '../api/evaluacionesApi'

const ESTADO_OPTIONS = [
  { id: 'todas', label: 'Todas' },
  { id: 'entregadas', label: 'Entregadas' },
  { id: 'no_entregadas', label: 'No entregadas' },
  { id: 'borrador', label: 'En borrador' },
  { id: 'calificadas', label: 'Calificadas' },
  { id: 'tardias', label: 'Tardías' },
]

function getEstadoBadge(estado) {
  switch (estado) {
    case 'CALIFICADA':
      return { text: 'Calificada', cls: 'bg-emerald-100 text-emerald-900' }
    case 'ENVIADA':
      return { text: 'Entregada', cls: 'bg-sky-100 text-sky-900' }
    case 'EN_REVISION':
      return { text: 'En revisión', cls: 'bg-indigo-100 text-indigo-900' }
    case 'BORRADOR':
      return { text: 'Borrador (sin enviar)', cls: 'bg-amber-100 text-amber-900' }
    case 'REABIERTA':
      return { text: 'Reabierta', cls: 'bg-violet-100 text-violet-900' }
    default:
      return { text: 'No entregada', cls: 'bg-rose-100 text-rose-900' }
  }
}

export default function SeguimientoEntregasPanel({
  seccionId = null,
  tasks = [],
  isStudent = false,
}) {
  const [estadoFiltro, setEstadoFiltro] = useState('todas')
  const [tareaFiltro, setTareaFiltro] = useState('')
  const [search, setSearch] = useState('')

  const filters = {
    seccion: seccionId || undefined,
    tarea: tareaFiltro ? Number(tareaFiltro) : undefined,
    estado_entrega: estadoFiltro,
    search: search.trim() || undefined,
  }

  const seguimientoQuery = useQuery({
    queryKey: queryKeys.evaluaciones.seguimiento(filters),
    queryFn: () => fetchSeguimientoEntregas(filters),
    enabled: seccionId == null || Boolean(seccionId),
  })

  const items = seguimientoQuery.data?.items || []
  const resumen = seguimientoQuery.data?.resumen || {
    total: 0,
    entregadas: 0,
    no_entregadas: 0,
    borradores: 0,
    calificadas: 0,
    tardias: 0,
  }

  return (
    <section
      className="space-y-4 rounded-xl border border-line bg-card p-5 shadow-xs"
      data-tour="eval-seguimiento"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div>
          <h2 className="text-sm font-extrabold text-ink">
            Consulta de Tareas Entregadas y No Entregadas
          </h2>
          <p className="text-[11px] text-muted">
            {isStudent
              ? 'Filtra tus tareas para revisar rápidamente cuáles ya entregaste y cuáles siguen pendientes.'
              : 'Filtra por tarea, estado de entrega o estudiante para identificar entregas recibidas y alumnos sin entrega.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-2 text-[11px] font-bold">
          <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-900">
            Entregadas: {resumen.entregadas}
          </span>
          <span className="rounded-full bg-rose-100 px-2.5 py-1 text-rose-900">
            No entregadas: {resumen.no_entregadas}
          </span>
          <span className="rounded-full bg-sky-100 px-2.5 py-1 text-sky-900">
            Calificadas: {resumen.calificadas}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex flex-wrap gap-1.5">
          {ESTADO_OPTIONS.map((opt) => (
            <button
              className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                estadoFiltro === opt.id
                  ? 'bg-primary text-white'
                  : 'bg-subtle text-muted hover:text-ink'
              }`}
              key={opt.id}
              onClick={() => setEstadoFiltro(opt.id)}
              type="button"
            >
              {opt.label}
            </button>
          ))}
        </div>

        {tasks.length > 0 && (
          <select
            aria-label="Filtrar por tarea"
            className="rounded-xl border border-line bg-subtle px-3 py-1.5 text-xs font-semibold text-ink"
            onChange={(e) => setTareaFiltro(e.target.value)}
            value={tareaFiltro}
          >
            <option value="">Todas las tareas</option>
            {tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {t.titulo}
              </option>
            ))}
          </select>
        )}

        <div className="relative min-w-[200px] flex-1">
          <span
            className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base text-muted"
            aria-hidden="true"
          >
            search
          </span>
          <input
            className="w-full rounded-xl border border-line bg-subtle py-1.5 pl-9 pr-3 text-xs text-ink"
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isStudent
                ? 'Buscar por título de tarea...'
                : 'Buscar por alumno, RUT, correo o tarea...'
            }
            value={search}
          />
        </div>

        {(estadoFiltro !== 'todas' || tareaFiltro || search) && (
          <button
            className="text-xs font-bold text-primary hover:underline"
            onClick={() => {
              setEstadoFiltro('todas')
              setTareaFiltro('')
              setSearch('')
            }}
            type="button"
          >
            Limpiar filtros
          </button>
        )}
      </div>

      {seguimientoQuery.isLoading ? (
        <LoadingState label="Consultando estado de entregas..." />
      ) : seguimientoQuery.isError ? (
        <ErrorState
          message={extractApiError(
            seguimientoQuery.error,
            'No se pudo consultar el seguimiento de entregas.',
          )}
          onRetry={() => seguimientoQuery.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          icon="fact_check"
          title="No se encontraron registros con los filtros aplicados"
          description="Prueba seleccionando otro estado de entrega o limpiando el término de búsqueda."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-line bg-subtle text-[11px] font-bold uppercase text-muted">
              <tr>
                <th className="px-4 py-2.5">Tarea</th>
                {!isStudent && <th className="px-4 py-2.5">Estudiante</th>}
                <th className="px-4 py-2.5">Estado</th>
                <th className="px-4 py-2.5">Fecha envío</th>
                <th className="px-4 py-2.5">Nota</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {items.map((row) => {
                const badge = getEstadoBadge(row.estado_entrega)
                return (
                  <tr
                    className="hover:bg-subtle/50"
                    key={`${row.tarea_id}-${row.estudiante_id}`}
                  >
                    <td className="px-4 py-2.5">
                      <p className="font-bold text-ink">{row.tarea_titulo}</p>
                      <p className="text-[11px] text-muted">
                        {row.tarea_fecha_limite
                          ? `Límite: ${new Date(row.tarea_fecha_limite).toLocaleString('es-CL')}`
                          : 'Sin fecha límite'}
                      </p>
                    </td>
                    {!isStudent && (
                      <td className="px-4 py-2.5">
                        <p className="font-semibold text-ink">
                          {row.estudiante_nombre}
                        </p>
                        <p className="font-mono text-[11px] text-muted">
                          {row.estudiante_rut}
                        </p>
                      </td>
                    )}
                    <td className="px-4 py-2.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${badge.cls}`}
                        >
                          {badge.text}
                        </span>
                        {row.es_tardia && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                            Tardía
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-muted">
                      {row.fecha_envio
                        ? new Date(row.fecha_envio).toLocaleString('es-CL')
                        : '—'}
                    </td>
                    <td className="px-4 py-2.5">
                      {row.nota_final != null ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                            row.nota_final >= 4.0
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-rose-100 text-rose-900'
                          }`}
                        >
                          {Number(row.nota_final).toFixed(1)} ·{' '}
                          {row.estado_conceptual}
                        </span>
                      ) : (
                        <span className="text-muted">Pendiente</span>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
