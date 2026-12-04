import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '../../../contexts/auth-context'
import { queryKeys } from '../../../shared/lib/queryKeys'
import { extractApiError } from '../../../shared/lib/pagination'
import { getUserRoleCode, ROLES } from '../../../shared/lib/roles'
import {
  EmptyState,
  Modal,
  PageHeader,
} from '../../../shared/components/ui/StateViews'
import { fetchSecciones } from '../../academico/api/academicoApi'
import {
  calificarEntregaEvaluacion,
  confirmarEntregaEvaluacion,
  createEvaluacionTarea,
  createRubrica,
  deleteEvaluacionTarea,
  fetchEntregasEvaluacion,
  fetchEvaluacionTareas,
  fetchRubricas,
  marcarEnRevisionEvaluacion,
  reabrirEntregaEvaluacion,
  submitEntregaEvaluacion,
  toggleAnularTarea,
  toggleOcultarTarea,
  updateEvaluacionTarea,
} from '../api/evaluacionesApi'
import CreateTareaForm from '../components/CreateTareaForm'
import EditTareaModal from '../components/EditTareaModal'
import ExportGradesButton from '../components/ExportGradesButton'
import TareasList from '../components/TareasList'
import EntregasPanel from '../components/EntregasPanel'
import SeguimientoEntregasPanel from '../components/SeguimientoEntregasPanel'

const ESTADOS_ENTREGADOS = new Set(['ENVIADA', 'EN_REVISION', 'CALIFICADA'])

export default function EvaluacionesPage() {
  const { user } = useAuth()
  const roleCode = getUserRoleCode(user)
  const canCreateOrGrade =
    roleCode === ROLES.DOCENTE || roleCode === ROLES.ADMIN
  const isStudent = roleCode === ROLES.ESTUDIANTE

  const [searchParams, setSearchParams] = useSearchParams()
  const [selectedTaskId, setSelectedTaskId] = useState(null)
  const [taskFilter, setTaskFilter] = useState('todas')
  const [taskSearch, setTaskSearch] = useState('')
  const [editingTask, setEditingTask] = useState(null)
  const [annulTarget, setAnnulTarget] = useState(null)
  const [annulReason, setAnnulReason] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const queryClient = useQueryClient()

  const seccionFromUrl = searchParams.get('seccion') || ''

  const seccionesQuery = useQuery({
    queryKey: queryKeys.academico.secciones(),
    queryFn: () => fetchSecciones(),
  })

  const sections = seccionesQuery.data?.items || []
  const activeSeccionId =
    seccionFromUrl || (sections.length > 0 ? String(sections[0].id) : '')

  const tareasQuery = useQuery({
    queryKey: queryKeys.evaluaciones.tareas({
      seccion: activeSeccionId ? Number(activeSeccionId) : undefined,
    }),
    queryFn: () =>
      fetchEvaluacionTareas({
        seccion: activeSeccionId ? Number(activeSeccionId) : undefined,
      }),
    enabled: Boolean(activeSeccionId),
  })

  const entregasQuery = useQuery({
    queryKey: queryKeys.evaluaciones.entregas({
      seccion: activeSeccionId ? Number(activeSeccionId) : undefined,
      tarea: selectedTaskId,
    }),
    queryFn: () =>
      fetchEntregasEvaluacion({
        seccion: activeSeccionId ? Number(activeSeccionId) : undefined,
        tarea: selectedTaskId || undefined,
      }),
    enabled: Boolean(activeSeccionId),
  })

  const rubricasQuery = useQuery({
    queryKey: ['evaluaciones', 'rubricas'],
    queryFn: fetchRubricas,
    enabled: canCreateOrGrade,
  })

  function invalidateEvaluaciones() {
    queryClient.invalidateQueries({ queryKey: ['evaluaciones'] })
  }

  const createRubricaMutation = useMutation({
    mutationFn: createRubrica,
    onSuccess: () => {
      toast.success('Rúbrica creada exitosamente.')
      queryClient.invalidateQueries({ queryKey: ['evaluaciones', 'rubricas'] })
    },
    onError: (err) => {
      toast.error(extractApiError(err, 'No se pudo crear la rúbrica.'))
    },
  })

  const markInReviewMutation = useMutation({
    mutationFn: marcarEnRevisionEvaluacion,
    onSuccess: invalidateEvaluaciones,
  })

  const reopenDeliveryMutation = useMutation({
    mutationFn: reabrirEntregaEvaluacion,
    onSuccess: () => {
      toast.success('Entrega reabierta para que el estudiante realice un nuevo intento.')
      invalidateEvaluaciones()
    },
    onError: (err) => {
      toast.error(extractApiError(err, 'No se pudo reabrir la entrega.'))
    },
  })

  const createTaskMutation = useMutation({
    mutationFn: createEvaluacionTarea,
    onSuccess: () => {
      toast.success(
        'Tarea creada exitosamente. Se enviarán notificaciones si está visible.',
      )
      invalidateEvaluaciones()
    },
    onError: (err) => {
      toast.error(extractApiError(err, 'No se pudo crear la tarea.'))
    },
  })

  const updateTaskMutation = useMutation({
    mutationFn: ({ id, payload }) => updateEvaluacionTarea(id, payload),
    onSuccess: () => {
      toast.success('Tarea actualizada correctamente.')
      setEditingTask(null)
      invalidateEvaluaciones()
    },
    onError: (err) => {
      toast.error(extractApiError(err, 'No se pudo actualizar la tarea.'))
    },
  })

  const toggleVisibilityMutation = useMutation({
    mutationFn: ({ id, esVisible }) => toggleOcultarTarea(id, esVisible),
    onSuccess: (_data, vars) => {
      toast.success(
        vars.esVisible
          ? 'La tarea ahora es visible para los estudiantes.'
          : 'La tarea fue ocultada para los estudiantes.',
      )
      invalidateEvaluaciones()
    },
    onError: (err) => {
      toast.error(extractApiError(err, 'No se pudo cambiar la visibilidad de la tarea.'))
    },
  })

  const toggleAnnulMutation = useMutation({
    mutationFn: ({ id, anulada, motivo_anulacion }) =>
      toggleAnularTarea(id, { anulada, motivo_anulacion }),
    onSuccess: (_data, vars) => {
      toast.success(
        vars.anulada
          ? 'Tarea anulada correctamente.'
          : 'Tarea reactivada correctamente.',
      )
      setAnnulTarget(null)
      setAnnulReason('')
      invalidateEvaluaciones()
    },
    onError: (err) => {
      toast.error(extractApiError(err, 'No se pudo actualizar la anulación de la tarea.'))
    },
  })

  const deleteTaskMutation = useMutation({
    mutationFn: deleteEvaluacionTarea,
    onSuccess: () => {
      toast.success('Tarea eliminada definitivamente.')
      setDeleteTarget(null)
      invalidateEvaluaciones()
    },
    onError: (err) => {
      toast.error(extractApiError(err, 'No se pudo eliminar la tarea.'))
    },
  })

  const submitDeliveryMutation = useMutation({
    mutationFn: submitEntregaEvaluacion,
    onSuccess: (_data, variables) => {
      if (variables?.es_borrador) {
        toast.success(
          'Entrega guardada en estado BORRADOR. Puedes continuar editándola antes del envío definitivo.',
        )
      } else {
        toast.success(
          'Entrega enviada de forma definitiva. Ya no admite modificaciones.',
        )
      }
      invalidateEvaluaciones()
    },
    onError: (err) => {
      toast.error(extractApiError(err, 'No se pudo registrar la entrega.'))
    },
  })

  const confirmDraftMutation = useMutation({
    mutationFn: confirmarEntregaEvaluacion,
    onSuccess: () => {
      toast.success(
        'Entrega enviada de forma definitiva. Ya no admite modificaciones.',
      )
      invalidateEvaluaciones()
    },
    onError: (err) => {
      toast.error(
        extractApiError(err, 'No se pudo confirmar el envío definitivo.'),
      )
    },
  })

  const gradeDeliveryMutation = useMutation({
    mutationFn: calificarEntregaEvaluacion,
    onSuccess: () => {
      toast.success('Calificación guardada y notificada al estudiante.')
      invalidateEvaluaciones()
    },
    onError: (err) => {
      toast.error(extractApiError(err, 'No se pudo calificar la entrega.'))
    },
  })

  const tasks = useMemo(
    () =>
      (tareasQuery.data || []).filter(
        (task) => Number(task.seccion) === Number(activeSeccionId),
      ),
    [activeSeccionId, tareasQuery.data],
  )
  const taskIds = useMemo(() => new Set(tasks.map((t) => Number(t.id))), [tasks])
  const entregas = useMemo(
    () =>
      (entregasQuery.data || []).filter((e) => taskIds.has(Number(e.tarea))),
    [entregasQuery.data, taskIds],
  )

  const deliveredTaskIds = useMemo(
    () =>
      new Set(
        entregas
          .filter((e) => ESTADOS_ENTREGADOS.has(e.estado_codigo))
          .map((e) => Number(e.tarea)),
      ),
    [entregas],
  )

  const filteredTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase()
    return tasks.filter((task) => {
      if (taskFilter === 'entregadas' && !deliveredTaskIds.has(Number(task.id))) {
        return false
      }
      if (taskFilter === 'no_entregadas' && deliveredTaskIds.has(Number(task.id))) {
        return false
      }
      if (taskFilter === 'ocultas' && (task.anulada || task.es_visible)) {
        return false
      }
      if (taskFilter === 'anuladas' && !task.anulada) {
        return false
      }
      if (!q) return true
      return `${task.titulo} ${task.instrucciones || ''}`
        .toLowerCase()
        .includes(q)
    })
  }, [deliveredTaskIds, taskFilter, taskSearch, tasks])

  function handleSelectSeccion(nextSeccionId) {
    setSelectedTaskId(null)
    if (nextSeccionId) {
      setSearchParams({ seccion: String(nextSeccionId) })
    } else {
      setSearchParams({})
    }
  }

  const isMutatingTask =
    toggleVisibilityMutation.isPending ||
    toggleAnnulMutation.isPending ||
    deleteTaskMutation.isPending

  return (
    <div className="flex flex-col">
      <PageHeader
        eyebrow="Módulo de Evaluaciones por Sección"
        title="Tareas, Entregas (Borrador / Definitiva) y Calificaciones"
        badge={`${tasks.length} tareas en la sección`}
        description="Administra tareas (editar, ocultar, anular), consulta entregadas y no entregadas con filtros y exporta calificaciones."
        actions={
          activeSeccionId && (
            <ExportGradesButton
              label={
                isStudent
                  ? 'Exportar notas de la sección'
                  : 'Exportar notas de alumnos'
              }
              seccionId={Number(activeSeccionId)}
              subtitle="Descarga notas de la sección activa"
            />
          )
        }
      />

      <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-6 px-6 py-6 lg:px-10">
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line bg-card p-4 shadow-xs"
          data-tour="eval-section-select"
        >
          <div className="flex items-center gap-2">
            <span className="material-symbols-outlined text-lg text-primary">
              filter_alt
            </span>
            <div>
              <p className="text-xs font-extrabold text-ink">
                Sección académica seleccionada
              </p>
              <p className="text-[11px] text-muted">
                Solo se muestran las tareas y entregas que pertenecen a la sección activa.
              </p>
            </div>
          </div>

          <select
            className="min-w-[260px] rounded-xl border border-line bg-subtle px-3.5 py-2 text-xs font-bold text-ink"
            onChange={(e) => handleSelectSeccion(e.target.value)}
            value={activeSeccionId}
          >
            {sections.length === 0 ? (
              <option value="">Sin secciones disponibles</option>
            ) : (
              sections.map((sec) => (
                <option key={sec.id} value={sec.id}>
                  {sec.code} · {sec.title} (Sección {sec.section})
                </option>
              ))
            )}
          </select>
        </div>

        {!activeSeccionId ? (
          <EmptyState
            icon="school"
            title="Selecciona una sección académica"
            description="Elige una sección para visualizar sus tareas asignadas."
          />
        ) : (
          <>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {canCreateOrGrade && (
                <div className="lg:col-span-5" data-tour="eval-create-form">
                  <CreateTareaForm
                    defaultSeccionId={Number(activeSeccionId)}
                    isPending={createTaskMutation.isPending}
                    onCreateRubrica={(payload, onDone) =>
                      createRubricaMutation.mutate(payload, {
                        onSuccess: (created) => onDone?.(created),
                      })
                    }
                    onCreateTask={(payload, resetForm) =>
                      createTaskMutation.mutate(
                        { ...payload, seccion: Number(activeSeccionId) },
                        { onSuccess: resetForm },
                      )
                    }
                    rubricas={rubricasQuery.data || []}
                    sections={sections}
                  />
                </div>
              )}

              <div
                className={`space-y-6 ${
                  canCreateOrGrade ? 'lg:col-span-7' : 'lg:col-span-12'
                }`}
              >
                <section className="space-y-3">
                  <h2 className="text-sm font-extrabold text-ink">
                    Tareas de la sección ({filteredTasks.length} / {tasks.length})
                  </h2>

                  <div
                    className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-3 shadow-xs"
                    data-tour="eval-tasks-filters"
                  >
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { id: 'todas', label: 'Todas' },
                        { id: 'entregadas', label: 'Entregadas' },
                        { id: 'no_entregadas', label: 'No entregadas' },
                        ...(canCreateOrGrade
                          ? [
                              { id: 'ocultas', label: 'Ocultas' },
                              { id: 'anuladas', label: 'Anuladas' },
                            ]
                          : []),
                      ].map((opt) => (
                        <button
                          className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition ${
                            taskFilter === opt.id
                              ? 'bg-primary text-white'
                              : 'bg-subtle text-muted hover:text-ink'
                          }`}
                          key={opt.id}
                          onClick={() => setTaskFilter(opt.id)}
                          type="button"
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>

                    <input
                      className="min-w-[160px] flex-1 rounded-lg border border-line bg-subtle px-3 py-1 text-xs text-ink"
                      onChange={(e) => setTaskSearch(e.target.value)}
                      placeholder="Buscar tarea por título..."
                      value={taskSearch}
                    />
                  </div>

                  <TareasList
                    canManage={canCreateOrGrade}
                    entregas={entregas}
                    isLoading={tareasQuery.isLoading}
                    isMutatingTask={isMutatingTask}
                    isStudent={isStudent}
                    isSubmittingDelivery={submitDeliveryMutation.isPending}
                    onDeleteTask={(task) => setDeleteTarget(task)}
                    onEditTask={(task) => setEditingTask(task)}
                    onSelectTask={setSelectedTaskId}
                    onSubmitDelivery={(payload, reset) =>
                      submitDeliveryMutation.mutate(payload, { onSuccess: reset })
                    }
                    onToggleAnnulTask={(task) => {
                      if (task.anulada) {
                        toggleAnnulMutation.mutate({ id: task.id, anulada: false })
                      } else {
                        setAnnulTarget(task)
                        setAnnulReason('')
                      }
                    }}
                    onToggleVisibilityTask={(task) =>
                      toggleVisibilityMutation.mutate({
                        id: task.id,
                        esVisible: !task.es_visible,
                      })
                    }
                    selectedTaskId={selectedTaskId}
                    tasks={filteredTasks}
                  />
                </section>

                <section className="space-y-3">
                  <h2 className="text-sm font-extrabold text-ink">
                    Entregas y Calificaciones de la sección ({entregas.length})
                  </h2>
                  <EntregasPanel
                    canGrade={canCreateOrGrade}
                    entregas={entregas}
                    isConfirmingDraft={confirmDraftMutation.isPending}
                    isGrading={gradeDeliveryMutation.isPending}
                    isLoading={entregasQuery.isLoading}
                    isStudent={isStudent}
                    onConfirmDraftDelivery={(entregaId, reset) =>
                      confirmDraftMutation.mutate(entregaId, { onSuccess: reset })
                    }
                    onGradeDelivery={(payload, reset) =>
                      gradeDeliveryMutation.mutate(payload, { onSuccess: reset })
                    }
                    onMarkInReview={(entregaId) =>
                      markInReviewMutation.mutate(entregaId)
                    }
                    onReopenDelivery={(entregaId) =>
                      reopenDeliveryMutation.mutate(entregaId)
                    }
                  />
                </section>
              </div>
            </div>

            <SeguimientoEntregasPanel
              isStudent={isStudent}
              seccionId={Number(activeSeccionId)}
              tasks={tasks.filter((t) => !t.anulada)}
            />
          </>
        )}
      </div>

      <EditTareaModal
        isPending={updateTaskMutation.isPending}
        onClose={() => setEditingTask(null)}
        onSave={(payload) =>
          updateTaskMutation.mutate({ id: editingTask.id, payload })
        }
        rubricas={rubricasQuery.data || []}
        task={editingTask}
      />

      <Modal
        onClose={() => {
          setAnnulTarget(null)
          setAnnulReason('')
        }}
        open={Boolean(annulTarget)}
        title="Anular tarea"
      >
        <div className="space-y-4">
          <p className="text-xs text-muted">
            Vas a anular la tarea{' '}
            <strong className="text-ink">{annulTarget?.titulo}</strong>. Dejará de estar visible para los estudiantes y no admitirá nuevas entregas.
          </p>
          <div>
            <label className="mb-1 block text-xs font-bold text-ink" htmlFor="eval-motivo-anul">
              Motivo de anulación (opcional)
            </label>
            <textarea
              className="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink"
              id="eval-motivo-anul"
              onChange={(e) => setAnnulReason(e.target.value)}
              placeholder="Ej. Actividad reprogramada o reemplazada..."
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
        title="Eliminar tarea permanentemente"
      >
        <div className="space-y-4">
          <p className="text-xs text-muted">
            ¿Deseas eliminar definitivamente la tarea{' '}
            <strong className="text-ink">{deleteTarget?.titulo}</strong>? Esta acción eliminará también sus entregas asociadas. Si prefieres mantener el registro, usa <strong>Ocultar</strong> o <strong>Anular</strong>.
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
              disabled={deleteTaskMutation.isPending}
              onClick={() => deleteTaskMutation.mutate(deleteTarget.id)}
              type="button"
            >
              {deleteTaskMutation.isPending ? 'Eliminando...' : 'Eliminar tarea'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
