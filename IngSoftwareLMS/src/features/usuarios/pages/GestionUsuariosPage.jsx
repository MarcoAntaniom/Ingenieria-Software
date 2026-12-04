import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { queryKeys } from '../../../shared/lib/queryKeys'
import { extractApiError } from '../../../shared/lib/pagination'
import { ErrorState, PageHeader } from '../../../shared/components/ui/StateViews'
import {
  createStudentProfile,
  createTeacherProfile,
  createUsuario,
  fetchRoles,
  fetchStudentProfiles,
  fetchTeacherProfiles,
  fetchUsuarios,
  updateUsuario,
} from '../api/usuariosApi'
import {
  fetchCarreras,
  fetchDepartamentos,
} from '../../academico/api/academicoApi'
import UsersTable from '../components/UsersTable'
import CreateUserForm from '../components/CreateUserForm'
import StudentProfileForm from '../components/StudentProfileForm'
import TeacherProfileForm from '../components/TeacherProfileForm'

export default function GestionUsuariosPage() {
  const [tab, setTab] = useState('usuarios')
  const [search, setSearch] = useState('')
  const [rolFiltro, setRolFiltro] = useState('')
  const [activoFiltro, setActivoFiltro] = useState('')
  const [perfilFiltro, setPerfilFiltro] = useState('')
  const queryClient = useQueryClient()

  const userFilters = {
    search: search.trim() || undefined,
    rol: rolFiltro || undefined,
    activo: activoFiltro || undefined,
    perfil: perfilFiltro || undefined,
  }

  const usuariosQuery = useQuery({
    queryKey: queryKeys.usuarios.list(userFilters),
    queryFn: () => fetchUsuarios(userFilters),
  })

  // Lista completa para formularios de vinculación de perfiles
  const allUsuariosQuery = useQuery({
    queryKey: queryKeys.usuarios.all,
    queryFn: () => fetchUsuarios(),
    enabled: tab === 'perfiles',
  })

  const rolesQuery = useQuery({
    queryKey: queryKeys.usuarios.roles,
    queryFn: fetchRoles,
  })

  const studentProfilesQuery = useQuery({
    queryKey: queryKeys.usuarios.studentProfiles,
    queryFn: fetchStudentProfiles,
  })

  const teacherProfilesQuery = useQuery({
    queryKey: queryKeys.usuarios.teacherProfiles,
    queryFn: fetchTeacherProfiles,
  })

  const carrerasQuery = useQuery({
    queryKey: queryKeys.academico.carreras,
    queryFn: fetchCarreras,
  })

  const departamentosQuery = useQuery({
    queryKey: queryKeys.academico.departamentos,
    queryFn: fetchDepartamentos,
  })

  const createUserMut = useMutation({
    mutationFn: createUsuario,
    onSuccess: () => {
      toast.success('Usuario creado exitosamente.')
      queryClient.invalidateQueries({ queryKey: queryKeys.usuarios.all })
    },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const toggleActiveMut = useMutation({
    mutationFn: ({ id, activo }) => updateUsuario(id, { activo }),
    onSuccess: () => {
      toast.success('Estado del usuario actualizado.')
      queryClient.invalidateQueries({ queryKey: queryKeys.usuarios.all })
    },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const createEstProfileMut = useMutation({
    mutationFn: createStudentProfile,
    onSuccess: () => {
      toast.success('Perfil de estudiante vinculado.')
      queryClient.invalidateQueries({
        queryKey: queryKeys.usuarios.studentProfiles,
      })
      queryClient.invalidateQueries({ queryKey: queryKeys.usuarios.all })
    },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const createDocProfileMut = useMutation({
    mutationFn: createTeacherProfile,
    onSuccess: () => {
      toast.success('Perfil docente vinculado.')
      queryClient.invalidateQueries({
        queryKey: queryKeys.usuarios.teacherProfiles,
      })
      queryClient.invalidateQueries({ queryKey: queryKeys.usuarios.all })
    },
    onError: (err) => toast.error(extractApiError(err)),
  })

  const users = usuariosQuery.data || []
  const profileFormUsers = allUsuariosQuery.data || users
  const hasActiveFilters = Boolean(search || rolFiltro || activoFiltro || perfilFiltro)

  return (
    <div className="flex flex-col">
      <PageHeader
        eyebrow="Administración de Plataforma"
        title="Gestión de Usuarios y Perfiles"
        badge={`${users.length} cuentas`}
        description="Consulta usuarios con filtros avanzados, crea cuentas institucionales y vincula perfiles de Estudiante y Docente."
      />

      <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-6 px-6 py-6 lg:px-10">
        <div
          className="flex w-max flex-wrap gap-2 rounded-xl border border-line bg-card p-2 shadow-xs"
          data-tour="usuarios-tabs"
        >
          {[
            { id: 'usuarios', label: 'Directorio y Creación de Usuarios' },
            { id: 'perfiles', label: 'Vincular Perfiles (Estudiante / Docente)' },
          ].map((t) => (
            <button
              className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
                tab === t.id
                  ? 'bg-primary text-white'
                  : 'text-muted hover:bg-subtle'
              }`}
              key={t.id}
              onClick={() => setTab(t.id)}
              type="button"
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'usuarios' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-8">
              <div
                className="space-y-3 rounded-xl border border-line bg-card p-4 shadow-xs"
                data-tour="usuarios-filters"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-extrabold text-ink">
                    Consulta con filtros de usuarios
                  </p>
                  {hasActiveFilters && (
                    <button
                      className="text-xs font-bold text-primary hover:underline"
                      onClick={() => {
                        setSearch('')
                        setRolFiltro('')
                        setActivoFiltro('')
                        setPerfilFiltro('')
                      }}
                      type="button"
                    >
                      Limpiar filtros
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="relative sm:col-span-2 lg:col-span-1">
                    <span
                      className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base text-muted"
                      aria-hidden="true"
                    >
                      search
                    </span>
                    <input
                      className="w-full rounded-xl border border-line bg-subtle py-2 pl-9 pr-3 text-xs text-ink"
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Nombre, RUT o correo..."
                      value={search}
                    />
                  </div>

                  <select
                    aria-label="Filtrar por rol"
                    className="rounded-xl border border-line bg-subtle px-3 py-2 text-xs font-semibold text-ink"
                    onChange={(e) => setRolFiltro(e.target.value)}
                    value={rolFiltro}
                  >
                    <option value="">Todos los roles</option>
                    {(rolesQuery.data || []).map((rol) => (
                      <option key={rol.id} value={rol.id}>
                        {rol.nombre}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label="Filtrar por estado"
                    className="rounded-xl border border-line bg-subtle px-3 py-2 text-xs font-semibold text-ink"
                    onChange={(e) => setActivoFiltro(e.target.value)}
                    value={activoFiltro}
                  >
                    <option value="">Todos los estados</option>
                    <option value="true">Solo activos</option>
                    <option value="false">Solo inactivos</option>
                  </select>

                  <select
                    aria-label="Filtrar por perfil académico"
                    className="rounded-xl border border-line bg-subtle px-3 py-2 text-xs font-semibold text-ink"
                    onChange={(e) => setPerfilFiltro(e.target.value)}
                    value={perfilFiltro}
                  >
                    <option value="">Todos los perfiles</option>
                    <option value="estudiante">Con perfil Estudiante</option>
                    <option value="docente">Con perfil Docente</option>
                    <option value="sin_perfil">Sin perfil académico</option>
                  </select>
                </div>
              </div>

              {usuariosQuery.isError ? (
                <ErrorState
                  message={extractApiError(
                    usuariosQuery.error,
                    'No se pudo cargar el directorio de usuarios.',
                  )}
                  onRetry={() => usuariosQuery.refetch()}
                />
              ) : (
                <UsersTable
                  isLoading={usuariosQuery.isLoading}
                  onToggleActive={(payload) => toggleActiveMut.mutate(payload)}
                  users={users}
                />
              )}
            </div>

            <div className="lg:col-span-4" data-tour="usuarios-create-form">
              <CreateUserForm
                isPending={createUserMut.isPending}
                onCreateUser={(payload, resetForm) =>
                  createUserMut.mutate(payload, { onSuccess: resetForm })
                }
                roles={rolesQuery.data || []}
              />
            </div>
          </div>
        )}

        {tab === 'perfiles' && (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <StudentProfileForm
              carreras={carrerasQuery.data || []}
              isPending={createEstProfileMut.isPending}
              onCreateStudentProfile={(payload, resetForm) =>
                createEstProfileMut.mutate(payload, { onSuccess: resetForm })
              }
              studentProfiles={studentProfilesQuery.data || []}
              users={profileFormUsers}
            />

            <TeacherProfileForm
              departamentos={departamentosQuery.data || []}
              isPending={createDocProfileMut.isPending}
              onCreateTeacherProfile={(payload, resetForm) =>
                createDocProfileMut.mutate(payload, { onSuccess: resetForm })
              }
              teacherProfiles={teacherProfilesQuery.data || []}
              users={profileFormUsers}
            />
          </div>
        )}
      </div>
    </div>
  )
}
