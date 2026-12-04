import { useState } from 'react'
import { Modal } from '../../../shared/components/ui/StateViews'

function SeccionFormBody({
  initialSeccion,
  asignaturas,
  periodos,
  teacherProfiles,
  onClose,
  onSubmit,
  isPending,
}) {
  const isEditing = Boolean(initialSeccion)
  const [asignaturaId, setAsignaturaId] = useState(
    initialSeccion?.raw?.asignatura?.id
      ? String(initialSeccion.raw.asignatura.id)
      : '',
  )
  const [periodoId, setPeriodoId] = useState(
    initialSeccion?.raw?.periodo_academico?.id
      ? String(initialSeccion.raw.periodo_academico.id)
      : '',
  )
  const [numeroSeccion, setNumeroSeccion] = useState(
    initialSeccion?.section ? String(initialSeccion.section) : '1',
  )
  const [docenteId, setDocenteId] = useState(
    initialSeccion?.docenteTitular?.docente_id
      ? String(initialSeccion.docenteTitular.docente_id)
      : '',
  )
  const [esVisible, setEsVisible] = useState(
    initialSeccion ? Boolean(initialSeccion.esVisible) : true,
  )

  function handleSubmit(event) {
    event.preventDefault()
    const payload = {
      asignatura_id: Number(asignaturaId),
      periodo_academico_id: Number(periodoId),
      numero_seccion: Number(numeroSeccion),
      es_visible: esVisible,
    }
    if (docenteId) {
      payload.docente_id = Number(docenteId)
    }

    onSubmit(payload, () => {
      if (!isEditing) {
        setAsignaturaId('')
        setPeriodoId('')
        setNumeroSeccion('1')
        setDocenteId('')
        setEsVisible(true)
      }
    })
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <div>
        <label className="mb-1 block text-xs font-bold text-ink" htmlFor="asig-select">
          Asignatura
        </label>
        <select
          className="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs font-semibold text-ink"
          id="asig-select"
          onChange={(e) => setAsignaturaId(e.target.value)}
          required
          value={asignaturaId}
        >
          <option value="">Selecciona una asignatura...</option>
          {asignaturas.map((asig) => (
            <option key={asig.id} value={asig.id}>
              {asig.codigo} — {asig.nombre}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-bold text-ink" htmlFor="per-select">
          Período Académico
        </label>
        <select
          className="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs font-semibold text-ink"
          id="per-select"
          onChange={(e) => setPeriodoId(e.target.value)}
          required
          value={periodoId}
        >
          <option value="">Selecciona un período...</option>
          {periodos.map((per) => (
            <option key={per.id} value={per.id}>
              {per.codigo} ({per.activo ? 'Activo' : 'Inactivo'})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-1 block text-xs font-bold text-ink" htmlFor="doc-select">
          Docente titular asignado a la sección
        </label>
        <select
          className="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs font-semibold text-ink"
          id="doc-select"
          onChange={(e) => setDocenteId(e.target.value)}
          required={!isEditing || teacherProfiles.length > 0}
          value={docenteId}
        >
          <option value="">Selecciona el docente asignado...</option>
          {teacherProfiles.map((doc) => (
            <option key={doc.id} value={doc.id}>
              {doc.usuario_nombre || `Docente #${doc.id}`}
              {doc.departamento_nombre ? ` — ${doc.departamento_nombre}` : ''}
            </option>
          ))}
        </select>
        {teacherProfiles.length === 0 ? (
          <p className="mt-1 text-[11px] font-semibold text-amber-800">
            No hay perfiles docentes registrados aún. Crea un perfil docente en Gestión de Usuarios.
          </p>
        ) : (
          <p className="mt-1 text-[11px] text-muted">
            El docente seleccionado quedará asignado como titular de esta sección.
          </p>
        )}
      </div>

      <div>
        <label className="mb-1 block text-xs font-bold text-ink" htmlFor="num-sec">
          Número de sección
        </label>
        <input
          className="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs font-semibold text-ink"
          id="num-sec"
          min="1"
          onChange={(e) => setNumeroSeccion(e.target.value)}
          required
          type="number"
          value={numeroSeccion}
        />
      </div>

      <label className="flex items-center gap-2 text-xs font-semibold text-ink">
        <input
          checked={esVisible}
          className="rounded border-line text-primary"
          onChange={(e) => setEsVisible(e.target.checked)}
          type="checkbox"
        />
        Sección visible para los estudiantes inscritos
      </label>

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
          {isPending
            ? 'Guardando...'
            : isEditing
              ? 'Guardar cambios'
              : 'Crear sección'}
        </button>
      </div>
    </form>
  )
}

export default function CreateSeccionModal({
  open,
  onClose,
  asignaturas,
  periodos,
  teacherProfiles = [],
  initialSeccion = null,
  onSubmit,
  isPending,
}) {
  const isEditing = Boolean(initialSeccion)
  const formKey = isEditing
    ? `edit-sec-${initialSeccion.id}-${initialSeccion.docenteTitular?.docente_id || 'none'}-${initialSeccion.esVisible}`
    : `create-sec-${open ? 'open' : 'closed'}`

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        isEditing
          ? `Editar sección ${initialSeccion.code} · Sec. ${initialSeccion.section}`
          : 'Crear nueva sección académica'
      }
    >
      <SeccionFormBody
        asignaturas={asignaturas}
        initialSeccion={initialSeccion}
        isPending={isPending}
        key={formKey}
        onClose={onClose}
        onSubmit={onSubmit}
        periodos={periodos}
        teacherProfiles={teacherProfiles}
      />
    </Modal>
  )
}
