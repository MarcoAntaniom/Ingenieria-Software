import { useEffect, useState } from 'react'
import api from '../../services/api'
import {
  getApiErrorMessage,
  getCollection,
  getPayload,
} from '../../services/resources'

const TABS = [
  { id: 'teacher-overview', label: 'Mis secciones' },
  { id: 'teacher-grading', label: 'Entregas' },
  { id: 'teacher-gradebook', label: 'Libro de calificaciones' },
  { id: 'teacher-contents', label: 'Contenidos' },
  { id: 'teacher-evaluations', label: 'Crear tarea' },
  { id: 'teacher-announcements', label: 'Avisos y foros' },
]

export function TeacherDashboardView({ activeSubView, onNavigate, user }) {
  const [sections, setSections] = useState([])
  const [loadingSections, setLoadingSections] = useState(true)
  const [sectionsError, setSectionsError] = useState('')
  const [activeTab, setActiveTab] = useState(activeSubView || 'teacher-overview')
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [allowLate, setAllowLate] = useState(false)
  const [savingTask, setSavingTask] = useState(false)
  const [taskError, setTaskError] = useState('')
  const [createdTasks, setCreatedTasks] = useState([])

  useEffect(() => {
    setActiveTab(activeSubView || 'teacher-overview')
  }, [activeSubView])

  useEffect(() => {
    let active = true
    setLoadingSections(true)

    getCollection('academico/secciones-docentes/')
      .then((rows) => {
        if (!active) return
        const displayName = [user?.nombres, user?.apellidos].filter(Boolean).join(' ')
        const expectedTeacher = displayName ? `Docente: ${displayName}` : ''
        setSections(
          rows
            .filter((row) => row.docente === expectedTeacher && row.seccion?.asignatura)
            .map((row) => ({
              id: row.id,
              code: row.seccion.asignatura.codigo,
              title: row.seccion.asignatura.nombre,
              number: row.seccion.numero_seccion,
              period: row.seccion.periodo_academico?.codigo,
              isLead: row.es_titular,
            })),
        )
      })
      .catch((error) => {
        if (active) {
          setSectionsError(
            getApiErrorMessage(error, 'No se pudieron cargar las secciones docentes.'),
          )
        }
      })
      .finally(() => {
        if (active) setLoadingSections(false)
      })

    return () => {
      active = false
    }
  }, [user])

  async function handleCreateTask(event) {
    event.preventDefault()
    setSavingTask(true)
    setTaskError('')

    try {
      const { data } = await api.post('evaluaciones/create/', {
        titulo: title.trim(),
        descripcion: description.trim(),
        fecha_cierre: new Date(dueDate).toISOString(),
        permite_atrasados: allowLate,
      })
      const task = getPayload(data)?.tarea
      if (!task?.id) {
        throw new Error('La API no devolvió la tarea creada.')
      }
      setCreatedTasks((previous) => [task, ...previous])
      setTitle('')
      setDescription('')
      setDueDate('')
      setAllowLate(false)
    } catch (error) {
      setTaskError(
        getApiErrorMessage(error, 'No se pudo crear la tarea en la API.'),
      )
    } finally {
      setSavingTask(false)
    }
  }

  const displayName = [user?.nombres, user?.apellidos].filter(Boolean).join(' ')
  const unsupportedView = activeTab !== 'teacher-overview' && activeTab !== 'teacher-evaluations'

  return (
    <section className="space-y-6">
      <header className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0B4F6C]">
            Portal docente
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-[#1F2937]">
            {displayName}
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            {user?.correo_institucional || ''}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3 text-center">
          <span className="block text-2xl font-extrabold text-[#0B4F6C]">
            {loadingSections ? '—' : sections.length}
          </span>
          <span className="text-xs text-[#64748B]">secciones asignadas</span>
        </div>
      </header>

      <nav className="flex gap-2 overflow-x-auto border-b border-[#E2E8F0] pb-2">
        {TABS.map((tab) => (
          <button
            className={`whitespace-nowrap rounded-xl px-4 py-2 text-xs font-bold ${
              activeTab === tab.id
                ? 'bg-[#0B4F6C] text-white'
                : 'text-[#4B5563] hover:bg-[#F1F5F9]'
            }`}
            key={tab.id}
            onClick={() => {
              setActiveTab(tab.id)
              onNavigate?.(tab.id)
            }}
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {sectionsError && (
        <p className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#991B1B]" role="alert">
          {sectionsError}
        </p>
      )}

      {activeTab === 'teacher-overview' && (
        <div className="grid gap-4 md:grid-cols-2">
          {sections.map((section) => (
            <article
              className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs"
              key={section.id}
            >
              <p className="font-mono text-xs font-bold text-[#0B4F6C]">
                {section.code} · Sección {section.number}
              </p>
              <h2 className="mt-2 text-lg font-bold text-[#1F2937]">{section.title}</h2>
              <p className="mt-2 text-xs text-[#64748B]">
                Período: {section.period || 'No informado'}
              </p>
              <p className="mt-1 text-xs text-[#64748B]">
                {section.isLead ? 'Docente titular' : 'Docente asignado'}
              </p>
            </article>
          ))}
          {!loadingSections && !sectionsError && sections.length === 0 && (
            <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-6 text-sm text-[#64748B]">
              La API no devolvió secciones asignadas a este docente.
            </p>
          )}
        </div>
      )}

      {activeTab === 'teacher-evaluations' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form
            className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs"
            onSubmit={handleCreateTask}
          >
            <div>
              <h2 className="text-lg font-bold text-[#1F2937]">Crear tarea</h2>
              <p className="mt-1 text-xs text-[#64748B]">
                Esta API crea tareas; no ofrece una ruta para consultarlas después.
              </p>
            </div>
            <label className="block text-xs font-semibold text-[#1F2937]">
              Título
              <input
                className="mt-1 w-full rounded-xl border border-[#E2E8F0] p-2.5"
                onChange={(event) => setTitle(event.target.value)}
                required
                value={title}
              />
            </label>
            <label className="block text-xs font-semibold text-[#1F2937]">
              Descripción
              <textarea
                className="mt-1 w-full rounded-xl border border-[#E2E8F0] p-2.5"
                onChange={(event) => setDescription(event.target.value)}
                rows={4}
                value={description}
              />
            </label>
            <label className="block text-xs font-semibold text-[#1F2937]">
              Fecha de cierre
              <input
                className="mt-1 w-full rounded-xl border border-[#E2E8F0] p-2.5"
                onChange={(event) => setDueDate(event.target.value)}
                required
                type="datetime-local"
                value={dueDate}
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-[#4B5563]">
              <input
                checked={allowLate}
                onChange={(event) => setAllowLate(event.target.checked)}
                type="checkbox"
              />
              Permitir entregas atrasadas
            </label>
            {taskError && (
              <p className="text-xs text-[#991B1B]" role="alert">{taskError}</p>
            )}
            <button
              className="rounded-xl bg-[#0B4F6C] px-4 py-2.5 text-xs font-bold text-white disabled:opacity-60"
              disabled={savingTask}
              type="submit"
            >
              {savingTask ? 'Guardando…' : 'Crear en la API'}
            </button>
          </form>

          <div className="space-y-3">
            <h2 className="text-lg font-bold text-[#1F2937]">Tareas creadas en esta sesión</h2>
            {createdTasks.map((task) => (
              <article
                className="rounded-xl border border-[#E2E8F0] bg-white p-4"
                key={task.id}
              >
                <h3 className="font-bold text-[#1F2937]">{task.titulo}</h3>
                {task.descripcion && (
                  <p className="mt-1 text-xs text-[#64748B]">{task.descripcion}</p>
                )}
                <p className="mt-2 text-xs text-[#64748B]">
                  Cierre: {new Date(task.fecha_cierre).toLocaleString()}
                </p>
              </article>
            ))}
            {createdTasks.length === 0 && (
              <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-5 text-xs text-[#64748B]">
                No se han creado tareas durante esta sesión.
              </p>
            )}
          </div>
        </div>
      )}

      {unsupportedView && (
        <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-6">
          <h2 className="font-bold text-[#1F2937]">
            Esta vista no tiene datos disponibles en la API.
          </h2>
          <p className="mt-2 text-xs text-[#64748B]">
            El backend actual no ofrece endpoints de lectura para entregas, calificaciones,
            contenidos, avisos ni foros.
          </p>
        </div>
      )}
    </section>
  )
}
