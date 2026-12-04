import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '../../../contexts/auth-context'
import { queryKeys } from '../../../shared/lib/queryKeys'
import { extractApiError } from '../../../shared/lib/pagination'
import { getUserRoleCode, ROLES } from '../../../shared/lib/roles'
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Modal,
  PageHeader,
} from '../../../shared/components/ui/StateViews'
import CourseCard from '../components/CourseCard'
import CreateSeccionModal from '../components/CreateSeccionModal'
import CreateInscripcionModal from '../components/CreateInscripcionModal'
import InscripcionesTable from '../components/InscripcionesTable'
import {
  createInscripcion,
  createSeccion,
  deleteSeccion,
  fetchAsignaturas,
  fetchEstadosInscripcion,
  fetchInscripciones,
  fetchPeriodosAcademicos,
  fetchSecciones,
  toggleAnularSeccion,
  toggleOcultarSeccion,
  updateSeccion,
} from '../api/academicoApi'
import {
  fetchStudentProfiles,
  fetchTeacherProfiles,
} from '../../usuarios/api/usuariosApi'

export default function CursosPage() {
  const [viewMode, setViewMode] = useState('secciones')
  const [estadoFiltro, setEstadoFiltro] = useState('todas')
  const [searchQuery, setSearchQuery] = useState('')
  const [seccionModalOpen, setSeccionModalOpen] = useState(false)
  const [editingSeccion, setEditingSeccion] = useState(null)
  const [annulTarget, setAnnulTarget] = useState(null)
  const [annulReason, setAnnulReason] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [inscripcionModalOpen, setInscripcionModalOpen] = useState(false)

  const { user } = useAuth()
  const roleCode = getUserRoleCode(user)
  const canManage = roleCode === ROLES.ADMIN || roleCode === ROLES.DOCENTE
  const queryClient = useQueryClient()

  const seccionesQuery = useQuery({
    queryKey: queryKeys.academico.secciones(),
    queryFn: () => fetchSecciones(),
  })

  const inscripcionesQuery = useQuery({
    queryKey: queryKeys.academico.inscripciones(),
    queryFn: fetchInscripciones,
  })

  const isSeccionDialogOpen = seccionModalOpen || Boolean(editingSeccion)

  const asignaturasQuery = useQuery({
    queryKey: queryKeys.academico.asignaturas(),
    queryFn: fetchAsignaturas,
    enabled: canManage && isSeccionDialogOpen,
  })

  const periodosQuery = useQuery({
    queryKey: queryKeys.academico.periodos,
    queryFn: fetchPeriodosAcademicos,
    enabled: canManage && isSeccionDialogOpen,
  })

  const teacherProfilesQuery = useQuery({
    queryKey: queryKeys.usuarios.teacherProfiles,
    queryFn: fetchTeacherProfiles,
    enabled: canManage && isSeccionDialogOpen,
  })

  const studentProfilesQuery = useQuery({
    queryKey: queryKeys.usuarios.studentProfiles,
    queryFn: fetchStudentProfiles,
    enabled: canManage && inscripcionModalOpen,
  })

  const estadosInscripcionQuery = useQuery({
    queryKey: queryKeys.academico.estadosInscripcion,
    queryFn: fetchEstadosInscripcion,
    enabled: canManage && inscripcionModalOpen,
  })

  const createSeccionMutation = useMutation({
    mutationFn: createSeccion,
    onSuccess: () => {
      toast.success('Sección creada y docente asignado correctamente.')
      setSeccionModalOpen(false)
      queryClient.invalidateQueries({ queryKey: ['academico'] })
    },
    onError: (err) => {
      toast.error(extractApiError(err, 'No se pudo crear la sección.'))
    },
  })

  const updateSeccionMutation = useMutation({
    mutationFn: ({ id, payload }) => updateSeccion(id, payload),
    onSuccess: () => {
      toast.success('Sección actualizada correctamente.')
      setEditingSeccion(null)
      queryClient.invalidateQueries({ queryKey: ['academico'] })
    },
    onError: (err) => {
      toast.error(extractApiError(err, 'No se pudo actualizar la sección.'))
    },
  })

  const toggleVisibilityMutation = useMutation({
    mutationFn: ({ id, esVisible }) => toggleOcultarSeccion(id, esVisible),
    onSuccess: (_data, vars) => {
      toast.success(
        vars.esVisible
          ? 'La sección ahora es visible para los estudiantes.'
          : 'La sección fue ocultada para los estudiantes.',
      )
      queryClient.invalidateQueries({ queryKey: ['academico'] })
    },
    onError: (err) => {
      toast.error(extractApiError(err, 'No se pudo cambiar la visibilidad de la sección.'))
    },
  })

  const toggleAnnulMutation = useMutation({
    mutationFn: ({ id, anulada, motivo_anulacion }) =>
      toggleAnularSeccion(id, { anulada, motivo_anulacion }),
    onSuccess: (_data, vars) => {
      toast.success(
        vars.anulada
          ? 'Sección anulada correctamente.'
          : 'Sección reactivada correctamente.',
      )
      setAnnulTarget(null)
      setAnnulReason('')
      queryClient.invalidateQueries({ queryKey: ['academico'] })
    },
    onError: (err) => {
      toast.error(extractApiError(err, 'No se pudo actualizar el estado de anulación.'))
    },
  })

  const deleteSeccionMutation = useMutation({
    mutationFn: deleteSeccion,
    onSuccess: () => {
      toast.success('Sección eliminada definitivamente.')
      setDeleteTarget(null)
      queryClient.invalidateQueries({ queryKey: ['academico'] })
    },
    onError: (err) => {
      toast.error(extractApiError(err, 'No se pudo eliminar la sección.'))
    },
  })

  const createInscripcionMutation = useMutation({
    mutationFn: createInscripcion,
    onSuccess: () => {
      toast.success('Estudiante inscrito correctamente en la sección.')
      setInscripcionModalOpen(false)
      queryClient.invalidateQueries({ queryKey: ['academico', 'inscripciones'] })
    },
    onError: (err) => {
      toast.error(extractApiError(err, 'No se pudo registrar la inscripción.'))
    },
  })

  const courses = useMemo(
    () => seccionesQuery.data?.items || [],
    [seccionesQuery.data],
  )
  const enrollments = inscripcionesQuery.data?.items || []

  const filteredCourses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return courses.filter((course) => {
      if (estadoFiltro === 'activa' && (course.anulada || !course.esVisible)) {
        return false
      }
      if (estadoFiltro === 'oculta' && (course.anulada || course.esVisible)) {
        return false
      }
      if (estadoFiltro === 'anulada' && !course.anulada) {
        return false
      }
      if (!q) return true
      return `${course.code} ${course.title} ${course.teacher} ${course.period} ${course.careerName}`
        .toLowerCase()
        .includes(q)
    })
  }, [courses, estadoFiltro, searchQuery])

  const isMutatingSection =
    toggleVisibilityMutation.isPending ||
    toggleAnnulMutation.isPending ||
    deleteSeccionMutation.isPending

  return (
    <div className="flex flex-col">
      <PageHeader
        eyebrow="Módulo Académico"
        title="Cursos, Secciones e Inscripciones"
        badge={`${courses.length} secciones`}
        description="Explora las secciones ofertadas, asigna docentes titulares, administra su visibilidad o anulación e ingresa al aula virtual."
        actions={
          canManage && (
            <div className="flex flex-wrap gap-2" data-tour="cursos-actions">
              <button
                className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-4 py-2 text-xs font-bold text-ink transition hover:bg-subtle"
                onClick={() => setInscripcionModalOpen(true)}
                type="button"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  person_add
                </span>
                Inscribir estudiante
              </button>
              <button
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-bold text-white transition hover:bg-primary-dark"
                onClick={() => {
                  setEditingSeccion(null)
                  setSeccionModalOpen(true)
                }}
                type="button"
              >
                <span className="material-symbols-outlined text-base" aria-hidden="true">
                  add
                </span>
                Nueva sección
              </button>
            </div>
          )
        }
      />

      <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-6 px-6 py-6 lg:px-10">
        <div
          className="flex w-max gap-2 rounded-xl border border-line bg-card p-2 shadow-xs"
          data-tour="cursos-tabs"
        >
          <button
            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
              viewMode === 'secciones'
                ? 'bg-primary text-white'
                : 'text-muted hover:bg-subtle'
            }`}
            onClick={() => setViewMode('secciones')}
            type="button"
          >
            Secciones Académicas ({courses.length})
          </button>
          <button
            className={`rounded-lg px-4 py-2 text-xs font-bold transition ${
              viewMode === 'inscripciones'
                ? 'bg-primary text-white'
                : 'text-muted hover:bg-subtle'
            }`}
            onClick={() => setViewMode('inscripciones')}
            type="button"
          >
            Inscripciones ({enrollments.length})
          </button>
        </div>

        {viewMode === 'secciones' ? (
          <>
            <div
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-card p-3.5 shadow-xs"
              data-tour="cursos-filters"
            >
              <div className="relative min-w-[220px] flex-1 max-w-md">
                <span
                  className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base text-muted"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  className="w-full rounded-xl border border-line bg-subtle py-2 pl-9 pr-3 text-xs text-ink"
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Buscar por asignatura, código, período o docente..."
                  value={searchQuery}
                />
              </div>

              {canManage && (
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { id: 'todas', label: `Todas (${courses.length})` },
                    {
                      id: 'activa',
                      label: `Activas (${courses.filter((c) => !c.anulada && c.esVisible).length})`,
                    },
                    {
                      id: 'oculta',
                      label: `Ocultas (${courses.filter((c) => !c.anulada && !c.esVisible).length})`,
                    },
                    {
                      id: 'anulada',
                      label: `Anuladas (${courses.filter((c) => c.anulada).length})`,
                    },
                  ].map((pill) => (
                    <button
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        estadoFiltro === pill.id
                          ? 'bg-primary text-white'
                          : 'bg-subtle text-muted hover:text-ink'
                      }`}
                      key={pill.id}
                      onClick={() => setEstadoFiltro(pill.id)}
                      type="button"
                    >
                      {pill.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {seccionesQuery.isLoading ? (
              <LoadingState label="Cargando secciones académicas..." />
            ) : seccionesQuery.isError ? (
              <ErrorState
                message={extractApiError(seccionesQuery.error)}
                onRetry={() => seccionesQuery.refetch()}
              />
            ) : filteredCourses.length === 0 ? (
              <EmptyState
                icon="school"
                title="No hay secciones que coincidan con el filtro"
                description="Ajusta la búsqueda o crea una nueva sección desde el botón superior."
              />
            ) : (
              <div
                className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3"
                data-tour="cursos-grid"
              >
                {filteredCourses.map((course) => (
                  <CourseCard
                    canManage={canManage}
                    course={course}
                    isBusy={isMutatingSection}
                    key={course.id}
                    onDelete={(sec) => setDeleteTarget(sec)}
                    onEdit={(sec) => {
                      setSeccionModalOpen(false)
                      setEditingSeccion(sec)
                    }}
                    onToggleAnnul={(sec) => {
                      if (sec.anulada) {
                        toggleAnnulMutation.mutate({
                          id: sec.id,
                          anulada: false,
                        })
                      } else {
                        setAnnulTarget(sec)
                        setAnnulReason('')
                      }
                    }}
                    onToggleVisibility={(sec) =>
                      toggleVisibilityMutation.mutate({
                        id: sec.id,
                        esVisible: !sec.esVisible,
                      })
                    }
                  />
                ))}
              </div>
            )}
          </>
        ) : inscripcionesQuery.isLoading ? (
          <LoadingState label="Consultando inscripciones..." />
        ) : inscripcionesQuery.isError ? (
          <ErrorState
            message={extractApiError(inscripcionesQuery.error)}
            onRetry={() => inscripcionesQuery.refetch()}
          />
        ) : enrollments.length === 0 ? (
          <EmptyState
            icon="how_to_reg"
            title="Sin registros de inscripción"
            description="No se encontraron inscripciones asociadas en este período."
          />
        ) : (
          <InscripcionesTable enrollments={enrollments} />
        )}
      </div>

      <CreateSeccionModal
        asignaturas={asignaturasQuery.data || []}
        initialSeccion={editingSeccion}
        isPending={
          createSeccionMutation.isPending || updateSeccionMutation.isPending
        }
        onClose={() => {
          setSeccionModalOpen(false)
          setEditingSeccion(null)
        }}
        onSubmit={(payload, resetForm) => {
          if (editingSeccion) {
            updateSeccionMutation.mutate({
              id: editingSeccion.id,
              payload,
            })
          } else {
            createSeccionMutation.mutate(payload, { onSuccess: resetForm })
          }
        }}
        open={isSeccionDialogOpen}
        periodos={periodosQuery.data || []}
        teacherProfiles={teacherProfilesQuery.data || []}
      />

      <CreateInscripcionModal
        estadosInscripcion={estadosInscripcionQuery.data || []}
        isPending={createInscripcionMutation.isPending}
        onClose={() => setInscripcionModalOpen(false)}
        onSubmit={(payload, resetForm) =>
          createInscripcionMutation.mutate(payload, { onSuccess: resetForm })
        }
        open={inscripcionModalOpen}
        secciones={courses.filter((c) => !c.anulada)}
        studentProfiles={studentProfilesQuery.data || []}
      />

      <Modal
        onClose={() => {
          setAnnulTarget(null)
          setAnnulReason('')
        }}
        open={Boolean(annulTarget)}
        title="Anular sección académica"
      >
        <div className="space-y-4">
          <p className="text-xs text-muted">
            Vas a anular{' '}
            <strong className="text-ink">
              {annulTarget?.code} · {annulTarget?.title} (Sec. {annulTarget?.section})
            </strong>
            . La sección dejará de mostrarse a los estudiantes y no se podrán publicar nuevas tareas hasta reactivarla.
          </p>
          <div>
            <label className="mb-1 block text-xs font-bold text-ink" htmlFor="motivo-anul-sec">
              Motivo de anulación (opcional)
            </label>
            <textarea
              className="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink"
              id="motivo-anul-sec"
              onChange={(e) => setAnnulReason(e.target.value)}
              placeholder="Ej. Fusión de paralelos o cierre por matrícula mínima..."
              rows={3}
              value={annulReason}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              className="rounded-xl border border-line px-4 py-2 text-xs font-bold text-muted"
              onClick={() => {
                setAnnulTarget(null)
                setAnnulReason('')
              }}
              type="button"
            >
              Cancelar
            </button>
            <button
              className="rounded-xl bg-danger px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              disabled={toggleAnnulMutation.isPending}
              onClick={() =>
                toggleAnnulMutation.mutate({
                  id: annulTarget.id,
                  anulada: true,
                  motivo_anulacion: annulReason.trim(),
                })
              }
              type="button"
            >
              {toggleAnnulMutation.isPending ? 'Anulando...' : 'Confirmar anulación'}
            </button>
          </div>
        </div>
      </Modal>

      <Modal
        onClose={() => setDeleteTarget(null)}
        open={Boolean(deleteTarget)}
        title="Eliminar sección permanentemente"
      >
        <div className="space-y-4">
          <p className="text-xs text-muted">
            ¿Seguro que deseas eliminar{' '}
            <strong className="text-ink">
              {deleteTarget?.code} · {deleteTarget?.title} (Sec. {deleteTarget?.section})
            </strong>
            ? Esta acción no se puede deshacer. Si prefieres conservar el historial, utiliza <strong>Ocultar</strong> o <strong>Anular</strong>.
          </p>
          <div className="flex justify-end gap-2">
            <button
              className="rounded-xl border border-line px-4 py-2 text-xs font-bold text-muted"
              onClick={() => setDeleteTarget(null)}
              type="button"
            >
              Cancelar
            </button>
            <button
              className="rounded-xl bg-danger px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
              disabled={deleteSeccionMutation.isPending}
              onClick={() => deleteSeccionMutation.mutate(deleteTarget.id)}
              type="button"
            >
              {deleteSeccionMutation.isPending ? 'Eliminando...' : 'Eliminar sección'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
