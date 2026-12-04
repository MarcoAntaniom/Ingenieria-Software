import { useState } from 'react'
import { toast } from 'sonner'
import { Modal } from '../../../shared/components/ui/StateViews'

function toLocalDateTimeInput(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function EditTareaFormBody({ task, rubricas, onClose, onSave, isPending }) {
  const [titulo, setTitulo] = useState(task?.titulo || '')
  const [instrucciones, setInstrucciones] = useState(task?.instrucciones || '')
  const [fechaApertura, setFechaApertura] = useState(() =>
    toLocalDateTimeInput(task?.fecha_apertura),
  )
  const [fechaLimite, setFechaLimite] = useState(() =>
    toLocalDateTimeInput(task?.fecha_limite),
  )
  const [puntajeMaximo, setPuntajeMaximo] = useState(
    task?.puntaje_maximo != null ? String(task.puntaje_maximo) : '7.0',
  )
  const [rubricaId, setRubricaId] = useState(
    task?.rubrica ? String(task.rubrica) : '',
  )
  const [permitirTardias, setPermitirTardias] = useState(
    Boolean(task?.permitir_entregas_tardias),
  )
  const [esVisible, setEsVisible] = useState(
    task ? Boolean(task.es_visible) : true,
  )

  function handleSubmit(event) {
    event.preventDefault()
    if (!titulo.trim()) {
      toast.error('El título de la tarea es obligatorio.')
      return
    }
    if (fechaApertura && fechaLimite) {
      const a = new Date(fechaApertura).getTime()
      const l = new Date(fechaLimite).getTime()
      if (l <= a) {
        toast.error('La fecha límite debe ser posterior a la fecha de apertura.')
        return
      }
    }

    const payload = {
      titulo: titulo.trim(),
      instrucciones: instrucciones.trim(),
      fecha_apertura: fechaApertura ? new Date(fechaApertura).toISOString() : task.fecha_apertura,
      fecha_limite: fechaLimite ? new Date(fechaLimite).toISOString() : null,
      puntaje_maximo: Number(puntajeMaximo),
      rubrica: rubricaId ? Number(rubricaId) : null,
      permitir_entregas_tardias: fechaLimite ? permitirTardias : false,
      es_visible: task.anulada ? false : esVisible,
    }
    onSave(payload)
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <div>
        <label className="mb-1 block text-xs font-bold text-ink" htmlFor="edit-tarea-titulo">
          Título de la tarea
        </label>
        <input
          className="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink"
          id="edit-tarea-titulo"
          onChange={(e) => setTitulo(e.target.value)}
          required
          value={titulo}
        />
      </div>

      <div>
        <label className="mb-1 block text-xs font-bold text-ink" htmlFor="edit-tarea-inst">
          Instrucciones
        </label>
        <textarea
          className="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink"
          id="edit-tarea-inst"
          onChange={(e) => setInstrucciones(e.target.value)}
          rows={3}
          value={instrucciones}
        />
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-bold text-ink" htmlFor="edit-tarea-ap">
            Fecha de apertura
          </label>
          <input
            className="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink"
            id="edit-tarea-ap"
            onChange={(e) => setFechaApertura(e.target.value)}
            required
            type="datetime-local"
            value={fechaApertura}
          />
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between gap-2">
            <label className="block text-xs font-bold text-ink" htmlFor="edit-tarea-lim">
              Fecha límite (opcional)
            </label>
            {fechaLimite && (
              <button
                className="text-[11px] font-semibold text-primary hover:underline"
                onClick={() => setFechaLimite('')}
                type="button"
              >
                Quitar fecha
              </button>
            )}
          </div>
          <input
            className="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink"
            id="edit-tarea-lim"
            onChange={(e) => setFechaLimite(e.target.value)}
            type="datetime-local"
            value={fechaLimite}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-bold text-ink" htmlFor="edit-tarea-pts">
            Nota / Puntaje máximo
          </label>
          <input
            className="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink"
            id="edit-tarea-pts"
            max="100"
            min="1"
            onChange={(e) => setPuntajeMaximo(e.target.value)}
            required
            step="0.1"
            type="number"
            value={puntajeMaximo}
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-bold text-ink" htmlFor="edit-tarea-rub">
            Rúbrica (opcional)
          </label>
          <select
            className="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink"
            id="edit-tarea-rub"
            onChange={(e) => setRubricaId(e.target.value)}
            value={rubricaId}
          >
            <option value="">Sin rúbrica</option>
            {rubricas.map((rub) => (
              <option key={rub.id} value={rub.id}>
                {rub.titulo}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-2">
        <label className="flex items-center gap-2 text-xs font-semibold text-ink">
          <input
            checked={fechaLimite ? permitirTardias : false}
            className="rounded border-line text-primary disabled:opacity-50"
            disabled={!fechaLimite}
            onChange={(e) => setPermitirTardias(e.target.checked)}
            type="checkbox"
          />
          Permitir entregas tardías (máx. 1 hora · -1% nota)
        </label>

        {!task?.anulada && (
          <label className="flex items-center gap-2 text-xs font-semibold text-ink">
            <input
              checked={esVisible}
              className="rounded border-line text-primary"
              onChange={(e) => setEsVisible(e.target.checked)}
              type="checkbox"
            />
            Visible para estudiantes
          </label>
        )}
      </div>

      <div className="flex justify-end gap-2 pt-2">
        <button
          className="rounded-xl border border-line px-4 py-2 text-xs font-bold text-muted hover:bg-subtle"
          onClick={onClose}
          type="button"
        >
          Cancelar
        </button>
        <button
          className="rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
          disabled={isPending}
          type="submit"
        >
          {isPending ? 'Guardando...' : 'Guardar cambios'}
        </button>
      </div>
    </form>
  )
}

export default function EditTareaModal({
  task,
  rubricas = [],
  onClose,
  onSave,
  isPending = false,
}) {
  return (
    <Modal
      onClose={onClose}
      open={Boolean(task)}
      title={task ? `Editar tarea: ${task.titulo}` : 'Editar tarea'}
    >
      {task && (
        <EditTareaFormBody
          isPending={isPending}
          key={`edit-tarea-${task.id}-${task.titulo}-${task.es_visible}-${task.anulada}`}
          onClose={onClose}
          onSave={onSave}
          rubricas={rubricas}
          task={task}
        />
      )}
    </Modal>
  )
}
