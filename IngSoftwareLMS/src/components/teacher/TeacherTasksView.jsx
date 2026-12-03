import { useState } from 'react'
import { useEliminarTarea, useEstadoEntregas, useTareasDocente } from '../../features/tareas/useTareas'
import { normalizeApiError } from '../../lib/apiClient'
import { formatDateTime } from '../../lib/format'
import { Alert } from '../feedback/Alert'
import { EmptyState } from '../feedback/EmptyState'
import { MockBanner } from '../feedback/MockBanner'

const FILTROS = [
  { valor: '', etiqueta: 'Todos' },
  { valor: 'entregada', etiqueta: 'Entregaron' },
  { valor: 'no_entregada', etiqueta: 'No entregaron' },
]

function EntregasDialog({ tarea, onClose }) {
  const [estado, setEstado] = useState('')
  const { data, isLoading, error } = useEstadoEntregas(tarea.id, estado)
  const resumen = data?.data
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
      <div aria-labelledby="ent-title" aria-modal="true" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl" role="dialog">
        <h2 className="break-words text-lg font-extrabold text-[#1F2937]" id="ent-title">Entregas: {tarea.titulo}</h2>
        <div aria-label="Filtrar por estado de entrega" className="mt-3 flex flex-wrap gap-2" role="group">
          {FILTROS.map((f) => (
            <button
              aria-pressed={estado === f.valor}
              className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${estado === f.valor ? 'border-[#0B4F6C] bg-[#0B4F6C] text-white' : 'border-[#CBD5E1] text-[#475569]'}`}
              key={f.valor || 'todos'}
              onClick={() => setEstado(f.valor)}
              type="button"
            >
              {f.etiqueta}
            </button>
          ))}
        </div>
        {resumen?.isMock || data?.isMock ? <MockBanner reason={data?.mockReason} /> : null}
        {isLoading && <p className="mt-3 text-sm text-[#64748B]" role="status">Cargando entregas.</p>}
        {error && <Alert variant="danger">{normalizeApiError(error).message}</Alert>}
        {resumen && (
          <>
            <p className="mt-3 text-xs text-[#475569]">
              <strong>Entregadas:</strong> {resumen.entregadas} &nbsp; <strong>Pendientes:</strong> {resumen.no_entregadas}
            </p>
            <ul className="mt-2 max-h-72 divide-y divide-[#E2E8F0] overflow-y-auto">
              {resumen.estudiantes.length === 0 && <li className="py-2 text-xs text-[#64748B]">Sin estudiantes para este filtro.</li>}
              {resumen.estudiantes.map((e) => (
                <li className="flex items-center justify-between gap-3 py-2 text-xs" key={e.estudiante_id}>
                  <span className="break-words font-semibold text-[#1F2937]">{e.nombre}</span>
                  <span className={e.entregada ? 'font-bold text-[#047857]' : 'font-bold text-[#B42318]'}>
                    {e.entregada ? `Entregada${e.es_fuera_de_plazo ? ' (fuera de plazo)' : ''}` : 'No entregada'}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="mt-5 flex justify-end">
          <button autoFocus className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#475569]" onClick={onClose} type="button">Cerrar</button>
        </div>
      </div>
    </div>
  )
}

export function TeacherTasksView({ onCreate, onEdit }) {
  const { data, isLoading, error, refetch } = useTareasDocente()
  const eliminar = useEliminarTarea()
  const [toDelete, setToDelete] = useState(null)
  const [verEntregas, setVerEntregas] = useState(null)
  const tareas = data?.data || []

  return (
    <section aria-labelledby="teacher-tasks-title" className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0B4F6C]">Portal docente</p>
          <h1 className="text-2xl font-extrabold text-[#1F2937]" id="teacher-tasks-title">Mis tareas</h1>
        </div>
        <button className="rounded-xl bg-[#0B4F6C] px-4 py-2 text-xs font-bold text-white hover:bg-[#074968]" onClick={onCreate} type="button">
          + Crear tarea
        </button>
      </header>

      {data?.isMock && <MockBanner reason={data.mockReason} />}
      {isLoading && <p className="text-sm text-[#64748B]" role="status">Cargando tareas…</p>}
      {error && (
        <Alert action={<button className="text-xs font-bold underline" onClick={() => refetch()} type="button">Reintentar</button>} variant="danger">
          {normalizeApiError(error).message}
        </Alert>
      )}
      {!isLoading && !error && tareas.length === 0 && (
        <EmptyState actionLabel="Crear tarea" description="Crea la primera tarea de tus secciones." icon="assignment_add" onAction={onCreate} title="Aún no hay tareas" />
      )}

      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {tareas.map((t) => (
          <li className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs" key={t.id}>
            <h2 className="break-words text-sm font-bold text-[#1F2937]">{t.titulo}</h2>
            {t.curso && <p className="mt-1 text-xs text-[#64748B]">{t.curso}</p>}
            <p className="mt-2 text-xs text-[#475569]"><strong>Cierre:</strong> {formatDateTime(t.fecha_cierre)}</p>
            <p className="text-xs text-[#475569]">
              <strong>Atrasos:</strong> {t.permite_atrasados ? (t.aplica_penalizacion_atraso ? 'permitidos con penalización' : 'permitidos') : 'no permitidos'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button className="rounded-xl border border-[#0B4F6C] px-3 py-1.5 text-xs font-bold text-[#0B4F6C]" onClick={() => onEdit(t.id)} type="button">Editar</button>
              <button className="rounded-xl border border-[#CBD5E1] px-3 py-1.5 text-xs font-bold text-[#475569]" onClick={() => setVerEntregas(t)} type="button">Ver entregas</button>
              <button className="rounded-xl border border-[#FECACA] px-3 py-1.5 text-xs font-bold text-[#B42318]" onClick={() => setToDelete(t)} type="button">Eliminar</button>
            </div>
          </li>
        ))}
      </ul>

      {verEntregas && <EntregasDialog onClose={() => setVerEntregas(null)} tarea={verEntregas} />}

      {toDelete && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
          <div aria-labelledby="del-title" aria-modal="true" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl" role="dialog">
            <h2 className="text-lg font-extrabold text-[#1F2937]" id="del-title">¿Eliminar la tarea?</h2>
            <p className="mt-2 break-words text-sm text-[#475569]">«{toDelete.titulo}» se eliminará. Si ya tiene entregas, el servidor lo impedirá.</p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button autoFocus className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#475569]" disabled={eliminar.isPending} onClick={() => setToDelete(null)} type="button">Cancelar</button>
              <button className="rounded-xl bg-[#B42318] px-4 py-2 text-xs font-bold text-white disabled:opacity-50" disabled={eliminar.isPending} onClick={() => eliminar.mutate(toDelete.id, { onSettled: () => setToDelete(null) })} type="button">
                {eliminar.isPending ? 'Eliminando…' : 'Eliminar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
