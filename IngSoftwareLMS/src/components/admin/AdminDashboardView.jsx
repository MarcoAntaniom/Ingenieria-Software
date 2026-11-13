import { useEffect, useMemo, useState } from 'react'
import api from '../../services/api'
import { getApiErrorMessage, getCollection } from '../../services/resources'

const TABS = [
  { id: 'admin-overview', label: 'Resumen' },
  { id: 'admin-users', label: 'Usuarios' },
  { id: 'admin-periods', label: 'Períodos' },
  { id: 'admin-catalog', label: 'Catálogo y secciones' },
  { id: 'admin-enrollment', label: 'Inscripciones' },
  { id: 'admin-archive', label: 'Archivo' },
  { id: 'admin-audit', label: 'Auditoría' },
  { id: 'admin-settings', label: 'Parámetros' },
]

const RESOURCE_PATHS = {
  users: 'usuarios/read/',
  periods: 'academico/periodos-academicos/',
  careers: 'academico/carreras/',
  subjects: 'academico/asignaturas/',
  sections: 'academico/secciones/',
}

function Field({ label, ...inputProps }) {
  return (
    <label className="block text-xs font-semibold text-[#1F2937]">
      {label}
      <input
        className="mt-1 w-full rounded-xl border border-[#E2E8F0] p-2.5"
        {...inputProps}
      />
    </label>
  )
}

export function AdminDashboardView({ activeSubView, onNavigate }) {
  const [activeTab, setActiveTab] = useState(activeSubView || 'admin-overview')
  const [users, setUsers] = useState([])
  const [periods, setPeriods] = useState([])
  const [careers, setCareers] = useState([])
  const [subjects, setSubjects] = useState([])
  const [sections, setSections] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadErrors, setLoadErrors] = useState([])
  const [requestError, setRequestError] = useState('')
  const [notice, setNotice] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [search, setSearch] = useState('')
  const [userFormOpen, setUserFormOpen] = useState(false)
  const [periodFormOpen, setPeriodFormOpen] = useState(false)
  const [subjectFormOpen, setSubjectFormOpen] = useState(false)
  const [sectionFormOpen, setSectionFormOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const [newUser, setNewUser] = useState({
    rut: '',
    nombres: '',
    apellidos: '',
    correo_institucional: '',
    password_hash: '',
    rol_id: '',
  })
  const [newPeriod, setNewPeriod] = useState({
    codigo: '',
    fecha_inicio: '',
    fecha_fin: '',
  })
  const [newSubject, setNewSubject] = useState({
    codigo: '',
    nombre: '',
    carrera_id: '',
  })
  const [newSection, setNewSection] = useState({
    asignatura_id: '',
    periodo_academico_id: '',
    numero_seccion: '',
  })

  useEffect(() => {
    setActiveTab(activeSubView || 'admin-overview')
  }, [activeSubView])

  useEffect(() => {
    let active = true
    setLoading(true)
    setLoadErrors([])
    Promise.all(
      Object.entries(RESOURCE_PATHS).map(async ([resource, path]) => {
        try {
          return [resource, await getCollection(path), null]
        } catch (error) {
          return [
            resource,
            [],
            `${path}: ${getApiErrorMessage(error, 'No se pudieron cargar los datos.')}`,
          ]
        }
      }),
    )
      .then((results) => {
        if (!active) return
        const errors = []
        results.forEach(([resource, rows, error]) => {
          if (error) errors.push(error)
          if (resource === 'users') setUsers(rows)
          if (resource === 'periods') setPeriods(rows)
          if (resource === 'careers') setCareers(rows)
          if (resource === 'subjects') setSubjects(rows)
          if (resource === 'sections') setSections(rows)
        })
        setLoadErrors(errors)
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [reloadKey])

  const roles = useMemo(() => {
    const uniqueRoles = new Map()
    users.forEach((user) => {
      if (user.rol?.id != null && user.rol?.nombre) {
        uniqueRoles.set(user.rol.id, user.rol.nombre)
      }
    })
    return [...uniqueRoles].map(([id, name]) => ({ id, name }))
  }, [users])

  const filteredUsers = useMemo(() => {
    const normalizedSearch = search.trim().toLocaleLowerCase('es')
    if (!normalizedSearch) return users
    return users.filter((user) =>
      [
        user.rut,
        user.nombres,
        user.apellidos,
        user.correo_institucional,
        user.rol?.nombre,
      ]
        .filter(Boolean)
        .join(' ')
        .toLocaleLowerCase('es')
        .includes(normalizedSearch),
    )
  }, [users, search])

  async function submitResource(event, path, body, closeForm, label) {
    event.preventDefault()
    setSubmitting(true)
    setRequestError('')
    setNotice('')
    try {
      await api.post(path, body)
      closeForm(false)
      setNotice(`${label} creado correctamente.`)
      setReloadKey((key) => key + 1)
    } catch (error) {
      setRequestError(getApiErrorMessage(error, 'No se pudo guardar el registro en la API.'))
    } finally {
      setSubmitting(false)
    }
  }

  async function togglePeriod(period) {
    setRequestError('')
    try {
      await api.patch(`academico/periodos-academicos/${period.id}/`, {
        activo: !period.activo,
      })
      setReloadKey((key) => key + 1)
    } catch (error) {
      setRequestError(getApiErrorMessage(error, 'No se pudo actualizar el período en la API.'))
    }
  }

  async function toggleUserStatus(user) {
    setRequestError('')
    try {
      await api.put(`usuarios/update/${user.id}/`, { activo: !user.activo })
      setReloadKey((key) => key + 1)
    } catch (error) {
      setRequestError(
        getApiErrorMessage(error, 'No se pudo actualizar el estado del usuario en la API.'),
      )
    }
  }

  const studentCount = users.filter((user) =>
    String(user.rol?.codigo || '').toUpperCase().includes('EST'),
  ).length
  const teacherCount = users.filter((user) =>
    String(user.rol?.codigo || '').toUpperCase().includes('DOC'),
  ).length
  const activePeriodCount = periods.filter((period) => period.activo).length
  const unavailableTab =
    ['admin-enrollment', 'admin-archive', 'admin-audit', 'admin-settings'].includes(activeTab)

  return (
    <section className="space-y-6">
      <header className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0B4F6C]">
            Administración académica
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-[#1F2937]">
            Datos del sistema
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            Información obtenida de los endpoints académicos y de usuarios.
          </p>
        </div>
        <button
          className="rounded-xl border border-[#E2E8F0] px-4 py-2 text-xs font-bold text-[#4B5563] hover:bg-[#F8FAFC]"
          onClick={() => setReloadKey((key) => key + 1)}
          type="button"
        >
          Actualizar datos
        </button>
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

      {loadErrors.map((error) => (
        <p
          className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]"
          key={error}
          role="alert"
        >
          {error}
        </p>
      ))}
      {requestError && (
        <p className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs text-[#991B1B]" role="alert">
          {requestError}
        </p>
      )}
      {notice && (
        <p className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-xs text-[#166534]" role="status">
          {notice}
        </p>
      )}
      {loading && (
        <p className="text-xs text-[#64748B]" role="status">Cargando datos desde la API…</p>
      )}

      {activeTab === 'admin-overview' && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ['Usuarios', users.length],
            ['Estudiantes', studentCount],
            ['Docentes', teacherCount],
            ['Períodos activos', activePeriodCount],
            ['Asignaturas', subjects.length],
            ['Secciones', sections.length],
          ].map(([label, value]) => (
            <article className="rounded-2xl border border-[#E2E8F0] bg-white p-5" key={label}>
              <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">{label}</p>
              <p className="mt-2 text-3xl font-extrabold text-[#0B4F6C]">
                {loading ? '—' : value}
              </p>
            </article>
          ))}
        </div>
      )}

      {activeTab === 'admin-users' && (
        <div className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#1F2937]">Usuarios</h2>
              <p className="text-xs text-[#64748B]">
                Listado de usuarios recibido desde usuarios/read/.
              </p>
            </div>
            <button
              className="rounded-xl bg-[#0B4F6C] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              disabled={!roles.length}
              onClick={() => setUserFormOpen((open) => !open)}
              type="button"
            >
              Crear usuario
            </button>
          </div>
          {userFormOpen && (
            <form
              className="grid gap-3 rounded-xl bg-[#F8FAFC] p-4 sm:grid-cols-2"
              onSubmit={(event) =>
                submitResource(
                  event,
                  'usuarios/create/',
                  { ...newUser, rol_id: Number(newUser.rol_id) },
                  setUserFormOpen,
                  'Usuario',
                )
              }
            >
              <Field label="RUT" onChange={(event) => setNewUser({ ...newUser, rut: event.target.value })} required value={newUser.rut} />
              <Field label="Nombres" onChange={(event) => setNewUser({ ...newUser, nombres: event.target.value })} required value={newUser.nombres} />
              <Field label="Apellidos" onChange={(event) => setNewUser({ ...newUser, apellidos: event.target.value })} required value={newUser.apellidos} />
              <Field label="Correo institucional" onChange={(event) => setNewUser({ ...newUser, correo_institucional: event.target.value })} required type="email" value={newUser.correo_institucional} />
              <Field label="Contraseña inicial" onChange={(event) => setNewUser({ ...newUser, password_hash: event.target.value })} required type="password" value={newUser.password_hash} />
              <label className="block text-xs font-semibold text-[#1F2937]">
                Rol
                <select
                  className="mt-1 w-full rounded-xl border border-[#E2E8F0] p-2.5"
                  onChange={(event) => setNewUser({ ...newUser, rol_id: event.target.value })}
                  required
                  value={newUser.rol_id}
                >
                  <option value="">Selecciona un rol existente</option>
                  {roles.map((role) => (
                    <option key={role.id} value={role.id}>{role.name}</option>
                  ))}
                </select>
              </label>
              <button
                className="rounded-xl bg-[#0B4F6C] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 sm:col-span-2"
                disabled={submitting}
                type="submit"
              >
                {submitting ? 'Guardando…' : 'Crear mediante la API'}
              </button>
            </form>
          )}
          <input
            className="w-full rounded-xl border border-[#E2E8F0] p-2.5 text-xs"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar por nombre, RUT, correo o rol"
            value={search}
          />
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#E2E8F0] text-[10px] uppercase text-[#64748B]">
                  <th className="pb-3">RUT</th>
                  <th className="pb-3">Nombre</th>
                  <th className="pb-3">Correo</th>
                  <th className="pb-3">Rol</th>
                  <th className="pb-3">Estado</th>
                  <th className="pb-3">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5F9]">
                {filteredUsers.map((user) => (
                  <tr key={user.id}>
                    <td className="py-3 font-mono">{user.rut}</td>
                    <td className="py-3 font-semibold">{[user.nombres, user.apellidos].filter(Boolean).join(' ')}</td>
                    <td className="py-3">{user.correo_institucional}</td>
                    <td className="py-3">{user.rol?.nombre || '—'}</td>
                    <td className="py-3">{user.activo ? 'Activo' : 'Inactivo'}</td>
                    <td className="py-3">
                      <button
                        className="rounded-lg border border-[#E2E8F0] px-2.5 py-1 text-[11px] font-bold"
                        onClick={() => toggleUserStatus(user)}
                        type="button"
                      >
                        {user.activo ? 'Desactivar' : 'Activar'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!loading && filteredUsers.length === 0 && (
              <p className="p-5 text-center text-xs text-[#64748B]">La API no devolvió usuarios coincidentes.</p>
            )}
          </div>
        </div>
      )}

      {activeTab === 'admin-periods' && (
        <div className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-[#1F2937]">Períodos académicos</h2>
              <p className="text-xs text-[#64748B]">GET/POST/PATCH periodos-academicos/</p>
            </div>
            <button className="rounded-xl bg-[#0B4F6C] px-4 py-2 text-xs font-bold text-white" onClick={() => setPeriodFormOpen((open) => !open)} type="button">
              Crear período
            </button>
          </div>
          {periodFormOpen && (
            <form
              className="grid gap-3 rounded-xl bg-[#F8FAFC] p-4 sm:grid-cols-3"
              onSubmit={(event) =>
                submitResource(
                  event,
                  RESOURCE_PATHS.periods,
                  { ...newPeriod, activo: false },
                  setPeriodFormOpen,
                  'Período',
                )
              }
            >
              <Field label="Código" onChange={(event) => setNewPeriod({ ...newPeriod, codigo: event.target.value })} required value={newPeriod.codigo} />
              <Field label="Fecha de inicio" onChange={(event) => setNewPeriod({ ...newPeriod, fecha_inicio: event.target.value })} required type="date" value={newPeriod.fecha_inicio} />
              <Field label="Fecha de término" onChange={(event) => setNewPeriod({ ...newPeriod, fecha_fin: event.target.value })} required type="date" value={newPeriod.fecha_fin} />
              <button className="rounded-xl bg-[#0B4F6C] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 sm:col-span-3" disabled={submitting} type="submit">
                {submitting ? 'Guardando…' : 'Crear mediante la API'}
              </button>
            </form>
          )}
          <div className="divide-y divide-[#E2E8F0]">
            {periods.map((period) => (
              <article className="flex flex-wrap items-center justify-between gap-3 py-4" key={period.id}>
                <div>
                  <h3 className="font-bold text-[#1F2937]">{period.codigo}</h3>
                  <p className="mt-1 text-xs text-[#64748B]">
                    {period.fecha_inicio} — {period.fecha_fin}
                  </p>
                </div>
                <button
                  className="rounded-lg border border-[#E2E8F0] px-3 py-1.5 text-xs font-bold"
                  onClick={() => togglePeriod(period)}
                  type="button"
                >
                  {period.activo ? 'Desactivar' : 'Activar'}
                </button>
              </article>
            ))}
            {!loading && periods.length === 0 && <p className="py-5 text-xs text-[#64748B]">No hay períodos en la API.</p>}
          </div>
        </div>
      )}

      {activeTab === 'admin-catalog' && (
        <div className="space-y-6">
          <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#1F2937]">Asignaturas</h2>
                <p className="text-xs text-[#64748B]">Catálogo disponible desde academico/asignaturas/</p>
              </div>
              <button className="rounded-xl bg-[#0B4F6C] px-4 py-2 text-xs font-bold text-white" onClick={() => setSubjectFormOpen((open) => !open)} type="button">
                Crear asignatura
              </button>
            </div>
            {subjectFormOpen && (
              <form
                className="grid gap-3 rounded-xl bg-[#F8FAFC] p-4 sm:grid-cols-3"
                onSubmit={(event) =>
                  submitResource(
                    event,
                    RESOURCE_PATHS.subjects,
                    { ...newSubject, carrera_id: Number(newSubject.carrera_id) },
                    setSubjectFormOpen,
                    'Asignatura',
                  )
                }
              >
                <Field label="Código" onChange={(event) => setNewSubject({ ...newSubject, codigo: event.target.value })} required value={newSubject.codigo} />
                <Field label="Nombre" onChange={(event) => setNewSubject({ ...newSubject, nombre: event.target.value })} required value={newSubject.nombre} />
                <label className="block text-xs font-semibold text-[#1F2937]">
                  Carrera
                  <select className="mt-1 w-full rounded-xl border border-[#E2E8F0] p-2.5" onChange={(event) => setNewSubject({ ...newSubject, carrera_id: event.target.value })} required value={newSubject.carrera_id}>
                    <option value="">Selecciona una carrera</option>
                    {careers.map((career) => <option key={career.id} value={career.id}>{career.nombre_carrera}</option>)}
                  </select>
                </label>
                <button className="rounded-xl bg-[#0B4F6C] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 sm:col-span-3" disabled={submitting} type="submit">
                  {submitting ? 'Guardando…' : 'Crear mediante la API'}
                </button>
              </form>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead><tr className="border-b border-[#E2E8F0] text-[10px] uppercase text-[#64748B]"><th className="pb-3">Código</th><th className="pb-3">Asignatura</th><th className="pb-3">Carrera</th><th className="pb-3">Secciones</th></tr></thead>
                <tbody className="divide-y divide-[#F1F5F9]">
                  {subjects.map((subject) => (
                    <tr key={subject.id}>
                      <td className="py-3 font-mono font-bold text-[#0B4F6C]">{subject.codigo}</td>
                      <td className="py-3 font-semibold">{subject.nombre}</td>
                      <td className="py-3">{subject.carrera?.nombre_carrera || '—'}</td>
                      <td className="py-3">{sections.filter((section) => section.asignatura?.id === subject.id).length}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!loading && subjects.length === 0 && <p className="py-5 text-xs text-[#64748B]">No hay asignaturas en la API.</p>}
            </div>
          </section>

          <section className="space-y-4 rounded-2xl border border-[#E2E8F0] bg-white p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#1F2937]">Secciones</h2>
                <p className="text-xs text-[#64748B]">Secciones académicas devueltas por la API.</p>
              </div>
              <button className="rounded-xl bg-[#0B4F6C] px-4 py-2 text-xs font-bold text-white" onClick={() => setSectionFormOpen((open) => !open)} type="button">
                Crear sección
              </button>
            </div>
            {sectionFormOpen && (
              <form
                className="grid gap-3 rounded-xl bg-[#F8FAFC] p-4 sm:grid-cols-3"
                onSubmit={(event) =>
                  submitResource(
                    event,
                    RESOURCE_PATHS.sections,
                    {
                      ...newSection,
                      asignatura_id: Number(newSection.asignatura_id),
                      periodo_academico_id: Number(newSection.periodo_academico_id),
                      numero_seccion: Number(newSection.numero_seccion),
                    },
                    setSectionFormOpen,
                    'Sección',
                  )
                }
              >
                <label className="block text-xs font-semibold text-[#1F2937]">
                  Asignatura
                  <select className="mt-1 w-full rounded-xl border border-[#E2E8F0] p-2.5" onChange={(event) => setNewSection({ ...newSection, asignatura_id: event.target.value })} required value={newSection.asignatura_id}>
                    <option value="">Selecciona una asignatura</option>
                    {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.codigo} · {subject.nombre}</option>)}
                  </select>
                </label>
                <label className="block text-xs font-semibold text-[#1F2937]">
                  Período
                  <select className="mt-1 w-full rounded-xl border border-[#E2E8F0] p-2.5" onChange={(event) => setNewSection({ ...newSection, periodo_academico_id: event.target.value })} required value={newSection.periodo_academico_id}>
                    <option value="">Selecciona un período</option>
                    {periods.map((period) => <option key={period.id} value={period.id}>{period.codigo}</option>)}
                  </select>
                </label>
                <Field label="Número de sección" min="1" onChange={(event) => setNewSection({ ...newSection, numero_seccion: event.target.value })} required type="number" value={newSection.numero_seccion} />
                <button className="rounded-xl bg-[#0B4F6C] px-4 py-2 text-xs font-bold text-white disabled:opacity-50 sm:col-span-3" disabled={submitting} type="submit">
                  {submitting ? 'Guardando…' : 'Crear mediante la API'}
                </button>
              </form>
            )}
            <div className="divide-y divide-[#E2E8F0]">
              {sections.map((section) => (
                <article className="py-3" key={section.id}>
                  <p className="font-semibold text-[#1F2937]">
                    {section.asignatura?.codigo} · Sección {section.numero_seccion}
                  </p>
                  <p className="mt-1 text-xs text-[#64748B]">
                    {section.asignatura?.nombre} · {section.periodo_academico?.codigo}
                  </p>
                </article>
              ))}
              {!loading && sections.length === 0 && <p className="py-5 text-xs text-[#64748B]">No hay secciones en la API.</p>}
            </div>
          </section>
        </div>
      )}

      {unavailableTab && (
        <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-6">
          <h2 className="font-bold text-[#1F2937]">Esta vista no tiene datos disponibles en la API.</h2>
          <p className="mt-2 text-xs text-[#64748B]">
            El backend actual no expone endpoints para inscripciones administrativas, archivado,
            auditoría ni configuración global.
          </p>
        </div>
      )}
    </section>
  )
}
