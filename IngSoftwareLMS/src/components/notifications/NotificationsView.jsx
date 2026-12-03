import { useState } from 'react'
import { formatDateTime } from '../../lib/format'
import { Alert } from '../feedback/Alert'
import { EmptyState } from '../feedback/EmptyState'
import { MockBanner } from '../feedback/MockBanner'

const WS_LABEL = {
  open: 'Tiempo real activo',
  connecting: 'Conectando tiempo real…',
  closed: 'Sin tiempo real (se actualiza al recargar)',
  idle: '',
}

export function NotificationsView({ notifications, onNavigate, onBack }) {
  const { items, isLoading, error, isMock, mockReason, wsStatus, refetch, markRead, markAllRead, isMarkingAll } = notifications
  const [filter, setFilter] = useState('all')
  const [type, setType] = useState('all')

  const types = [...new Set(items.map((n) => n.type))]
  const visible = items.filter(
    (n) => (filter === 'all' || n.unread) && (type === 'all' || n.type === type),
  )
  const unread = items.filter((n) => n.unread).length

  function open(n) {
    if (n.unread) markRead(n.id)
    if (n.data?.vista) onNavigate?.(n.data.vista)
  }

  return (
    <section aria-labelledby="notif-title" className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0B4F6C]">Avisos del sistema</p>
          <h1 className="text-2xl font-extrabold text-[#1F2937]" id="notif-title">Notificaciones</h1>
          {WS_LABEL[wsStatus] && <p className="mt-1 text-xs text-[#64748B]">{WS_LABEL[wsStatus]}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            className="rounded-xl bg-[#0B4F6C] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
            disabled={unread === 0 || isMarkingAll}
            onClick={() => markAllRead()}
            type="button"
          >
            Marcar todas como leídas
          </button>
          <button
            className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0B4F6C]"
            onClick={onBack}
            type="button"
          >
            Volver al panel
          </button>
        </div>
      </header>

      {isMock && <MockBanner reason={mockReason} />}

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-semibold text-[#475569]" htmlFor="notif-filter">
          Mostrar
          <select
            className="mt-1 block rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs"
            id="notif-filter"
            onChange={(e) => setFilter(e.target.value)}
            value={filter}
          >
            <option value="all">Todas</option>
            <option value="unread">No leídas ({unread})</option>
          </select>
        </label>
        <label className="text-xs font-semibold text-[#475569]" htmlFor="notif-type">
          Tipo
          <select
            className="mt-1 block rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-xs"
            id="notif-type"
            onChange={(e) => setType(e.target.value)}
            value={type}
          >
            <option value="all">Todos</option>
            {types.map((t) => <option key={t} value={t}>{t}</option>)}
          </select>
        </label>
      </div>

      {isLoading && <p className="text-sm text-[#64748B]" role="status">Cargando notificaciones…</p>}
      {error && (
        <Alert
          action={<button className="text-xs font-bold underline" onClick={() => refetch()} type="button">Reintentar</button>}
          variant="danger"
        >
          {error.message}
        </Alert>
      )}

      {!isLoading && !error && visible.length === 0 && (
        <EmptyState
          description="Cuando haya novedades aparecerán aquí."
          icon="notifications_off"
          title="No hay notificaciones"
        />
      )}

      <ul aria-live="polite" className="space-y-2">
        {visible.map((n) => (
          <li key={n.id}>
            <button
              className={`flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition hover:bg-[#F8FAFC] ${
                n.unread ? 'border-[#BAE6FD] bg-[#F0F9FF]' : 'border-[#E2E8F0] bg-white'
              }`}
              onClick={() => open(n)}
              type="button"
            >
              <span aria-hidden="true" className="material-symbols-outlined mt-0.5 text-[#0B4F6C]">{n.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="break-words text-sm font-bold text-[#1F2937]">{n.title}</span>
                  {n.unread && <span className="rounded-full bg-[#0B4F6C] px-2 py-0.5 text-xs font-bold text-white">Nueva</span>}
                </span>
                <span className="mt-1 block break-words text-xs text-[#475569]">{n.description}</span>
                <span className="mt-1 block text-xs text-[#64748B]">{formatDateTime(n.createdAt)} · {n.type}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
