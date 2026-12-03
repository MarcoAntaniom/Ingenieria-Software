import { useEffect, useRef, useState } from 'react'
import { useConfirmarEnvio, useGuardarBorrador, useTareasEstudiante, useTarea } from '../../features/entregas/useEntregas'
import { formatBytes, formatDateTime } from '../../lib/format'
import { normalizeApiError } from '../../lib/apiClient'
import { Alert } from '../feedback/Alert'
import { MockBanner } from '../feedback/MockBanner'

const MAX_BYTES = 50 * 1024 * 1024 // el servidor valida de nuevo (límite 50 MB)
const ALLOWED = ['pdf', 'docx', 'zip'] // mismas extensiones que valida el servidor

function validateFile(file) {
  const ext = file.name.split('.').pop()?.toLowerCase()
  if (!ALLOWED.includes(ext)) return `Formato no admitido (.${ext}). Admitidos: ${ALLOWED.join(', ')}.`
  if (file.size > MAX_BYTES) return `El archivo pesa ${formatBytes(file.size)} y el máximo es 50 MB.`
  return null
}

function ConfirmDialog({ onCancel, onConfirm, busy }) {
  const cancelRef = useRef(null)
  useEffect(() => {
    cancelRef.current?.focus()
    const onKey = (e) => { if (e.key === 'Escape' && !busy) onCancel() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onCancel, busy])

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
      <div aria-describedby="confirm-desc" aria-labelledby="confirm-title" aria-modal="true" className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl" role="dialog">
        <h2 className="text-lg font-extrabold text-[#1F2937]" id="confirm-title">¿Confirmar envío definitivo?</h2>
        <p className="mt-2 text-sm text-[#475569]" id="confirm-desc">
          Esta acción es definitiva: no podrás modificar el archivo salvo que tu docente reabra la entrega.
        </p>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#475569]" disabled={busy} onClick={onCancel} ref={cancelRef} type="button">Cancelar</button>
          <button className="rounded-xl bg-[#B42318] px-4 py-2 text-xs font-bold text-white disabled:opacity-50" disabled={busy} onClick={onConfirm} type="button">
            {busy ? 'Enviando…' : 'Confirmar envío'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function TaskDetailView({ taskId, onBack, onReceipt }) {
  const tareaQuery = useTarea(taskId)
  const { rows } = useTareasEstudiante()
  const guardar = useGuardarBorrador()
  const confirmar = useConfirmarEnvio()

  const [file, setFile] = useState(null)
  const [comment, setComment] = useState('')
  const [fileError, setFileError] = useState('')
  const [progress, setProgress] = useState(0)
  const [showConfirm, setShowConfirm] = useState(false)
  const abortRef = useRef(null)
  const touchedComment = useRef(false)

  const row = rows.find((r) => String(r.id) === String(taskId))
  const tarea = tareaQuery.data?.data
  const estado = row?.estado || 'PENDIENTE'
  const locked = ['ENVIADO', 'EN_REVISION'].includes(estado)
  const busy = guardar.isPending || confirmar.isPending

  useEffect(() => {
    if (row && !touchedComment.current) setComment(row.comentario || '')
  }, [row])

  if (tareaQuery.isLoading) return <p className="text-sm text-[#64748B]" role="status">Cargando tarea…</p>
  if (tareaQuery.error) {
    const err = normalizeApiError(tareaQuery.error)
    return (
      <section className="space-y-4">
        <Alert variant="danger">{err.message}</Alert>
        <button className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#0B4F6C]" onClick={onBack} type="button">Volver a pendientes</button>
      </section>
    )
  }

  function pickFile(e) {
    const f = e.target.files?.[0]
    if (!f) return
    const problem = validateFile(f)
    setFileError(problem || '')
    setFile(problem ? null : f)
  }

  function saveDraft() {
    if (busy || locked) return
    abortRef.current = new AbortController()
    setProgress(0)
    return guardar.mutateAsync({ tarea: taskId, archivo: file, comentario: comment, onProgress: setProgress, signal: abortRef.current.signal })
      .then(() => setFile(null))
      .catch(() => {})
  }

  function cancelUpload() {
    abortRef.current?.abort()
  }

  function doConfirm() {
    confirmar.mutate(row.entregaId, {
      onSuccess: ({ data }) => {
        setShowConfirm(false)
        onReceipt(data?.comprobante?.id_entrega ?? row.entregaId)
      },
      onError: () => setShowConfirm(false),
    })
  }

  const fieldErr = guardar.error ? normalizeApiError(guardar.error).fieldErrors : {}
  const titulo = tarea?.titulo || row?.titulo
  const descripcion = tarea?.descripcion ?? row?.descripcion
  const cierre = tarea?.fecha_cierre || row?.fechaCierre
  const atrasos = tarea?.permite_atrasados ?? row?.permiteAtrasados

  return (
    <section aria-labelledby="task-title" className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-wider text-[#0B4F6C]">Entrega de tarea</p>
          <h1 className="break-words text-2xl font-extrabold text-[#1F2937]" id="task-title">{titulo}</h1>
        </div>
        <button className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0B4F6C]" onClick={onBack} type="button">Volver a pendientes</button>
      </header>

      {tareaQuery.data?.isMock && <MockBanner reason={tareaQuery.data.mockReason} />}

      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
        {/* Texto plano: nunca se inyecta HTML del servidor */}
        <p className="whitespace-pre-line break-words text-sm text-[#334155]">{descripcion || 'Sin descripción.'}</p>
        <dl className="mt-4 grid grid-cols-1 gap-3 text-xs sm:grid-cols-3">
          <div><dt className="font-semibold text-[#64748B]">Fecha límite</dt><dd className="font-bold text-[#1F2937]">{formatDateTime(cierre)}</dd></div>
          <div><dt className="font-semibold text-[#64748B]">Entregas tardías</dt><dd className="font-bold text-[#1F2937]">{atrasos ? 'Permitidas' : 'No permitidas'}</dd></div>
          <div><dt className="font-semibold text-[#64748B]">Estado</dt><dd className="font-bold text-[#1F2937]">{estado}</dd></div>
        </dl>
      </div>

      {locked ? (
        <Alert variant="success">
          Tu entrega ya fue enviada.{' '}
          <button className="font-bold underline" onClick={() => onReceipt(row.entregaId)} type="button">Ver comprobante</button>
        </Alert>
      ) : (
        <form className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs" onSubmit={(e) => { e.preventDefault(); saveDraft() }}>
          <div>
            <label className="text-xs font-bold text-[#1F2937]" htmlFor="entrega-archivo">Archivo (máx. 50 MB)</label>
            <input
              accept={ALLOWED.map((x) => `.${x}`).join(',')}
              aria-describedby="entrega-archivo-ayuda"
              className="mt-1 block w-full text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-[#0B4F6C] file:px-3 file:py-2 file:text-xs file:font-bold file:text-white"
              disabled={busy}
              id="entrega-archivo"
              onChange={pickFile}
              type="file"
            />
            <p className="mt-1 text-xs text-[#64748B]" id="entrega-archivo-ayuda">
              Formatos: {ALLOWED.join(', ')}. El servidor vuelve a validar el archivo.
            </p>
            {file && <p className="mt-1 text-xs font-semibold text-[#166534]">Seleccionado: {file.name} ({formatBytes(file.size)})</p>}
            {!file && row?.archivo && <p className="mt-1 text-xs text-[#475569]">Archivo en borrador: {String(row.archivo).split('/').pop()}</p>}
            {(fileError || fieldErr.archivo) && <p className="mt-1 text-xs font-semibold text-[#B42318]" role="alert">{fileError || fieldErr.archivo}</p>}
          </div>

          <div>
            <label className="text-xs font-bold text-[#1F2937]" htmlFor="entrega-comentario">Comentario para el docente (opcional)</label>
            <textarea
              className="mt-1 block w-full rounded-xl border border-[#CBD5E1] p-3 text-sm"
              disabled={busy}
              id="entrega-comentario"
              maxLength={1000}
              onChange={(e) => { touchedComment.current = true; setComment(e.target.value) }}
              rows={3}
              value={comment}
            />
          </div>

          {guardar.isPending && (
            <div aria-live="polite" role="status">
              <div className="h-2 overflow-hidden rounded-full bg-[#E2E8F0]">
                <div className="h-full bg-[#0B4F6C] transition-all" style={{ width: `${progress}%` }} />
              </div>
              <p className="mt-1 text-xs text-[#64748B]">Subiendo… {progress}%
                <button className="ml-3 font-bold text-[#B42318] underline" onClick={cancelUpload} type="button">Cancelar</button>
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <button className="rounded-xl border border-[#0B4F6C] px-4 py-2 text-xs font-bold text-[#0B4F6C] disabled:opacity-50" disabled={busy || (!file && !comment)} type="submit">
              {guardar.isPending ? 'Guardando…' : 'Guardar borrador'}
            </button>
            <button
              className="rounded-xl bg-[#0B4F6C] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              disabled={busy || !row?.entregaId || !(row?.archivo)}
              onClick={() => setShowConfirm(true)}
              type="button"
            >
              Enviar entrega definitiva
            </button>
          </div>
          {!row?.entregaId && <p className="text-xs text-[#64748B]">Guarda un borrador con archivo para habilitar el envío definitivo.</p>}
        </form>
      )}

      {showConfirm && <ConfirmDialog busy={confirmar.isPending} onCancel={() => setShowConfirm(false)} onConfirm={doConfirm} />}
    </section>
  )
}
