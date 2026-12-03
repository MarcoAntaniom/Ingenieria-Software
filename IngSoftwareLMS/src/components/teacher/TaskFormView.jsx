import { useEffect, useRef, useState } from 'react'
import { useGuardarTarea, useMisSecciones, useTareaDocente } from '../../features/tareas/useTareas'
import { normalizeApiError } from '../../lib/apiClient'
import { Alert } from '../feedback/Alert'
import { MockBanner } from '../feedback/MockBanner'

const EMPTY = {
  seccion: '',
  titulo: '',
  descripcion: '',
  fechaCierre: '',
  permiteAtrasados: false,
  penaliza: false,
}

// <input type="datetime-local"> trabaja con la hora local del navegador.
function toLocalInput(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function validate(form, isEdit) {
  const errors = {}
  if (!form.seccion) errors.seccion = 'Selecciona la sección.'
  if (form.titulo.trim().length < 3) errors.titulo = 'El título debe tener al menos 3 caracteres.'
  if (form.titulo.length > 200) errors.titulo = 'El título no puede superar los 200 caracteres.'
  if (!form.fechaCierre) errors.fecha_cierre = 'Indica la fecha y hora límite.'
  else if (!isEdit && new Date(form.fechaCierre) <= new Date()) errors.fecha_cierre = 'La fecha límite debe ser futura.'
  if (form.penaliza && !form.permiteAtrasados) errors.penaliza = 'La penalización solo aplica si se permiten entregas fuera de plazo.'
  return errors
}

function Field({ id, label, error, hint, children }) {
  return (
    <div>
      <label className="text-xs font-bold text-[#1F2937]" htmlFor={id}>{label}</label>
      {children}
      {hint && !error && <p className="mt-1 text-xs text-[#64748B]" id={`${id}-hint`}>{hint}</p>}
      {error && <p className="mt-1 text-xs font-semibold text-[#B42318]" id={`${id}-error`} role="alert">{error}</p>}
    </div>
  )
}

const inputCls = 'mt-1 block w-full rounded-xl border border-[#CBD5E1] bg-white p-3 text-sm focus:border-[#0B4F6C] focus:outline-none focus:ring-2 focus:ring-[#0B4F6C]/20 disabled:bg-[#F8FAFC]'

export function TaskFormView({ taskId, onDone, onCancel }) {
  const isEdit = Boolean(taskId)
  const secciones = useMisSecciones()
  const tarea = useTareaDocente(taskId)
  const guardar = useGuardarTarea(taskId)

  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [confirming, setConfirming] = useState(false)
  const loaded = useRef(false)

  useEffect(() => {
    const t = tarea.data?.data
    if (isEdit && t && !loaded.current) {
      loaded.current = true
      setForm({
        seccion: String(t.seccion ?? ''),
        titulo: t.titulo || '',
        descripcion: t.descripcion || '',
        fechaCierre: toLocalInput(t.fecha_cierre),
        permiteAtrasados: Boolean(t.permite_atrasados),
        penaliza: Boolean(t.aplica_penalizacion_atraso),
      })
    }
  }, [isEdit, tarea.data])

  const set = (key) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setForm((prev) => {
      const next = { ...prev, [key]: value }
      if (key === 'permiteAtrasados' && !value) next.penaliza = false
      return next
    })
    setErrors((prev) => ({ ...prev, [key === 'fechaCierre' ? 'fecha_cierre' : key]: undefined }))
  }

  function submit(e) {
    e.preventDefault()
    const found = validate(form, isEdit)
    setErrors(found)
    if (Object.keys(found).length === 0) setConfirming(true)
  }

  function publish() {
    setConfirming(false)
    guardar.mutate(
      {
        seccion: Number(form.seccion),
        titulo: form.titulo.trim(),
        descripcion: form.descripcion.trim(),
        fecha_cierre: new Date(form.fechaCierre).toISOString(),
        permite_atrasados: form.permiteAtrasados,
        aplica_penalizacion_atraso: form.penaliza,
      },
      {
        onSuccess: () => onDone(),
        onError: (error) => {
          const info = normalizeApiError(error)
          if (info.kind === 'validation') {
            setErrors((prev) => ({ ...prev, ...info.fieldErrors, form: info.message }))
          }
        },
      },
    )
  }

  if (isEdit && tarea.isLoading) return <p className="text-sm text-[#64748B]" role="status">Cargando tarea…</p>
  if (isEdit && tarea.error) {
    return (
      <section className="space-y-4">
        <Alert variant="danger">{normalizeApiError(tarea.error).message}</Alert>
        <button className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#0B4F6C]" onClick={onCancel} type="button">Volver</button>
      </section>
    )
  }

  const busy = guardar.isPending
  const opciones = secciones.data?.data || []
  const isMock = secciones.data?.isMock || tarea.data?.isMock

  return (
    <section aria-labelledby="task-form-title" className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0B4F6C]">Portal docente</p>
          <h1 className="text-2xl font-extrabold text-[#1F2937]" id="task-form-title">{isEdit ? 'Editar tarea' : 'Crear tarea'}</h1>
        </div>
        <button className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0B4F6C]" onClick={onCancel} type="button">Volver a mis tareas</button>
      </header>

      {isMock && <MockBanner reason={secciones.data?.mockReason} />}
      {secciones.error && <Alert variant="danger">{normalizeApiError(secciones.error).message}</Alert>}
      {errors.form && <Alert variant="danger">{errors.form}</Alert>}
      {errors.non_field_errors && <Alert variant="danger">{errors.non_field_errors}</Alert>}

      <form className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs" noValidate onSubmit={submit}>
        <Field error={errors.seccion} id="tarea-seccion" label="Sección *">
          <select aria-describedby={errors.seccion ? 'tarea-seccion-error' : undefined} aria-invalid={Boolean(errors.seccion)} className={inputCls} disabled={busy || secciones.isLoading} id="tarea-seccion" onChange={set('seccion')} value={form.seccion}>
            <option value="">{secciones.isLoading ? 'Cargando secciones…' : 'Selecciona una sección'}</option>
            {opciones.map((s) => (
              <option key={s.id} value={s.id}>
                {s.asignatura?.codigo} · {s.asignatura?.nombre} · Sec. {s.numero_seccion}
                {s.periodo_academico?.codigo ? ` (${s.periodo_academico.codigo})` : ''}
              </option>
            ))}
          </select>
          {!secciones.isLoading && opciones.length === 0 && (
            <p className="mt-1 text-xs text-[#92400E]">No tienes secciones asignadas. Solicita la asignación a Coordinación.</p>
          )}
        </Field>

        <Field error={errors.titulo} id="tarea-titulo" label="Título *">
          <input aria-describedby={errors.titulo ? 'tarea-titulo-error' : undefined} aria-invalid={Boolean(errors.titulo)} className={inputCls} disabled={busy} id="tarea-titulo" maxLength={200} onChange={set('titulo')} type="text" value={form.titulo} />
        </Field>

        <Field error={errors.descripcion} hint="Instrucciones, formato de entrega y criterios. Se muestra como texto plano." id="tarea-descripcion" label="Descripción e instrucciones">
          <textarea className={inputCls} disabled={busy} id="tarea-descripcion" maxLength={5000} onChange={set('descripcion')} rows={5} value={form.descripcion} />
        </Field>

        <Field error={errors.fecha_cierre} hint="Hora de tu navegador; la institución usa America/Santiago." id="tarea-fecha" label="Fecha y hora límite *">
          <input aria-describedby={errors.fecha_cierre ? 'tarea-fecha-error' : 'tarea-fecha-hint'} aria-invalid={Boolean(errors.fecha_cierre)} className={inputCls} disabled={busy} id="tarea-fecha" onChange={set('fechaCierre')} type="datetime-local" value={form.fechaCierre} />
        </Field>

        <fieldset className="space-y-2">
          <legend className="text-xs font-bold text-[#1F2937]">Entregas fuera de plazo</legend>
          <label className="flex items-center gap-2 text-sm text-[#334155]" htmlFor="tarea-atrasos">
            <input checked={form.permiteAtrasados} className="size-4 accent-[#0B4F6C]" disabled={busy} id="tarea-atrasos" onChange={set('permiteAtrasados')} type="checkbox" />
            Permitir entregas después de la fecha límite
          </label>
          <label className={`flex items-center gap-2 text-sm ${form.permiteAtrasados ? 'text-[#334155]' : 'text-[#94A3B8]'}`} htmlFor="tarea-penaliza">
            <input checked={form.penaliza} className="size-4 accent-[#0B4F6C]" disabled={busy || !form.permiteAtrasados} id="tarea-penaliza" onChange={set('penaliza')} type="checkbox" />
            Aplicar penalización del 1 % por hora de atraso
          </label>
          {(errors.penaliza || errors.aplica_penalizacion_atraso) && (
            <p className="text-xs font-semibold text-[#B42318]" role="alert">{errors.penaliza || errors.aplica_penalizacion_atraso}</p>
          )}
        </fieldset>

        <div className="flex flex-wrap justify-end gap-2 border-t border-[#E2E8F0] pt-4">
          <button className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#475569]" disabled={busy} onClick={onCancel} type="button">Cancelar</button>
          <button className="rounded-xl bg-[#0B4F6C] px-5 py-2 text-xs font-bold text-white hover:bg-[#074968] disabled:opacity-50" disabled={busy || opciones.length === 0} type="submit">
            {busy ? 'Guardando…' : isEdit ? 'Guardar cambios' : 'Publicar tarea'}
          </button>
        </div>
      </form>

      {confirming && (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4">
          <div aria-labelledby="pub-title" aria-modal="true" className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl" role="dialog">
            <h2 className="text-lg font-extrabold text-[#1F2937]" id="pub-title">{isEdit ? '¿Guardar los cambios?' : '¿Publicar la tarea?'}</h2>
            <p className="mt-2 text-sm text-[#475569]">
              {isEdit
                ? 'Los estudiantes inscritos verán los cambios de inmediato.'
                : 'Los estudiantes inscritos en la sección la verán de inmediato en sus pendientes.'}
            </p>
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <button autoFocus className="rounded-xl border border-[#CBD5E1] px-4 py-2 text-xs font-bold text-[#475569]" onClick={() => setConfirming(false)} type="button">Revisar</button>
              <button className="rounded-xl bg-[#0B4F6C] px-4 py-2 text-xs font-bold text-white" onClick={publish} type="button">{isEdit ? 'Guardar' : 'Publicar'}</button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
