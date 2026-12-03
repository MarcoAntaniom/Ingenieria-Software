import { useState } from 'react'
import { useTareasEstudiante } from '../../features/entregas/useEntregas'
import { formatDateTime } from '../../lib/format'
import { Alert } from '../feedback/Alert'
import { EmptyState } from '../feedback/EmptyState'
import { MockBanner } from '../feedback/MockBanner'

const FILTERS = [
  { id: 'all', label: 'Todas' },
  { id: 'upcoming', label: 'Próximas' },
  { id: 'overdue', label: 'Vencidas' },
  { id: 'draft', label: 'Borradores' },
  { id: 'sent', label: 'Enviadas' },
]

const STATE_LABEL = {
  PENDIENTE: 'Pendiente',
  BORRADOR: 'Borrador',
  ENVIADO: 'Enviada',
  EN_REVISION: 'En revisión',
  REABIERTA: 'Reabierta',
}

const STATE_STYLE = {
  PENDIENTE: 'bg-[#FEF3C7] text-[#92400E]',
  BORRADOR: 'bg-[#E0F2FE] text-[#075985]',
  ENVIADO: 'bg-[#DCFCE7] text-[#166534]',
  EN_REVISION: 'bg-[#EDE9FE] text-[#5B21B6]',
  REABIERTA: 'bg-[#FEE2E2] text-[#991B1B]',
}

function isOverdue(row) {
  return row.fechaCierre && new Date(row.fechaCierre) < new Date() && !['ENVIADO', 'EN_REVISION'].includes(row.estado)
}

export function PendingTasksView({ onOpenTask, onBack }) {
  const { rows, isLoading, error, isMock, mockReason, refetch } = useTareasEstudiante()
  const [filter, setFilter] = useState('all')

  const visible = rows.filter((r) => {
    if (filter === 'upcoming') return !isOverdue(r) && ['PENDIENTE', 'BORRADOR', 'REABIERTA'].includes(r.estado)
    if (filter === 'overdue') return isOverdue(r)
    if (filter === 'draft') return r.estado === 'BORRADOR'
    if (filter === 'sent') return ['ENVIADO', 'EN_REVISION'].includes(r.estado)
    return true
  })

  return (
    <section aria-labelledby="pending-title" className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0B4F6C]">Evaluaciones y entregas</p>
          <h1 className="text-2xl font-extrabold text-[#1F2937]" id="pending-title">Mis pendientes</h1>
          <p className="mt-1 text-xs text-[#64748B]">Horario de Chile continental (America/Santiago).</p>
        </div>
        <button
          className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0B4F6C]"
          onClick={onBack}
          type="button"
        >
          Volver al panel
        </button>
      </header>

      {isMock && <MockBanner reason={mockReason} />}

      <div aria-label="Filtrar tareas" className="flex flex-wrap gap-2" role="group">
        {FILTERS.map((f) => (
          <button
            aria-pressed={filter === f.id}
            className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${
              filter === f.id ? 'border-[#0B4F6C] bg-[#0B4F6C] text-white' : 'border-[#CBD5E1] bg-white text-[#475569] hover:bg-[#F8FAFC]'
            }`}
            key={f.id}
            onClick={() => setFilter(f.id)}
            type="button"
          >
            {f.label}
          </button>
        ))}
      </div>

      {isLoading && <p className="text-sm text-[#64748B]" role="status">Cargando tareas…</p>}
      {error && (
        <Alert
          action={<button className="text-xs font-bold underline" onClick={() => refetch()} type="button">Reintentar</button>}
          variant="danger"
        >
          {error.message}
        </Alert>
      )}
      {!isLoading && !error && visible.length === 0 && (
        <EmptyState description="No hay tareas para este filtro." icon="task_alt" title="Sin tareas" />
      )}

      <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        {visible.map((r) => (
          <li className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs" key={r.id}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="min-w-0 break-words text-sm font-bold text-[#1F2937]">{r.titulo}</h2>
              <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATE_STYLE[r.estado] || STATE_STYLE.PENDIENTE}`}>
                {STATE_LABEL[r.estado] || r.estado}
              </span>
            </div>
            {r.curso && <p className="mt-1 text-xs text-[#64748B]">{r.curso}</p>}
            <p className="mt-2 text-xs text-[#475569]">
              <strong>Cierre:</strong> {formatDateTime(r.fechaCierre)}
              {isOverdue(r) && <span className="ml-2 font-bold text-[#B42318]">Vencida</span>}
            </p>
            <p className="text-xs text-[#475569]">
              <strong>Entregas tardías:</strong> {r.permiteAtrasados ? 'permitidas' : 'no permitidas'}
            </p>
            <button
              className="mt-3 rounded-xl bg-[#0B4F6C] px-4 py-2 text-xs font-bold text-white hover:bg-[#074968]"
              onClick={() => onOpenTask(r.id)}
              type="button"
            >
              {['ENVIADO', 'EN_REVISION'].includes(r.estado) ? 'Ver entrega' : 'Abrir y entregar'}
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
