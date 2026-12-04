import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { queryKeys } from '../../../shared/lib/queryKeys'
import { extractApiError } from '../../../shared/lib/pagination'
import { Modal } from '../../../shared/components/ui/StateViews'
import {
  calificarEntregaEvaluacion,
  confirmarEntregaEvaluacion,
  createEvaluacionTarea,
  createRubrica,
  deleteEvaluacionTarea,
  fetchEntregasEvaluacion,
  fetchRubricas,
  marcarEnRevisionEvaluacion,
  reabrirEntregaEvaluacion,
  submitEntregaEvaluacion,
  toggleAnularTarea,
  toggleOcultarTarea,
  updateEvaluacionTarea,
} from '../../evaluaciones/api/evaluacionesApi'
import CreateTareaForm from '../../evaluaciones/components/CreateTareaForm'
import EditTareaModal from '../../evaluaciones/components/EditTareaModal'
import TareasList from '../../evaluaciones/components/TareasList'
import EntregasPanel from '../../evaluaciones/components/EntregasPanel'
import SeguimientoEntregasPanel from '../../evaluaciones/components/SeguimientoEntregasPanel'

const ESTADOS_ENTREGADOS = new Set(['ENVIADA', 'EN_REVISION', 'CALIFICADA'])

export default function SectionTasksTab({
  seccionId,
  tasks = [],
  isLoadingTasks = false,
  canManageSection = false,
  isStudent = false,
}) {
  const [selectedTaskId, setSelectedTaskId] = useState(null)
  const [taskFilter, setTaskFilter] = useState('todas')
  const [taskSearch, setTaskSearch] = useState('')
  const [editingTask, setEditingTask] = useState(null)
  const [annulTarget, setAnnulTarget] = useState(null)
  const [annulReason, setAnnulReason] = useState('')
  const [deleteTarget, setDeleteTarget] = useState(null)
  const queryClient = useQueryClient()

  const sectionTasks = useMemo(
    () => tasks.filter((task) => Number(task.seccion) === Number(seccionId)),
    [seccionId, tasks],
  )

  const entregasQuery = useQuery({
    queryKey: queryKeys.evaluaciones.entregas({
      seccion: seccionId,
      tarea: selectedTaskId || undefined,
    }),
    queryFn: () =>
      fetchEntregasEvaluacion({
        seccion: seccionId,
        tarea: selectedTaskId || undefined,
      }),
  })

  const rubricasQuery = useQuery({
    queryKey: ['evaluaciones', 'rubricas'],
    queryFn: fetchRubricas,
    enabled: canManageSection,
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
      toast.success('Tarea creada exitosamente para esta sección.')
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

  const sectionTaskIds = useMemo(
    () => new Set(sectionTasks.map((t) => Number(t.id))),
    [sectionTasks],
  )
  const entregas = useMemo(
    () =>
      (entregasQuery.data || []).filter((e) =>
        sectionTaskIds.has(Number(e.tarea)),
      ),
    [entregasQuery.data, sectionTaskIds],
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
    return sectionTasks.filter((task) => {
      if (taskFilter === 'entregadas' && !deliveredTaskIds.has(Number(task.id))) {
        return false
      }
      if (taskFilter === 'no_entregadas' && deliveredTaskIds.has(Number(task.id))) {
        return false
      }
      if (taskFilter === 'visibles' && (task.anulada || !task.es_visible)) {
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
  }, [deliveredTaskIds, sectionTasks, taskFilter, taskSearch])

  const isMutatingTask =
    toggleVisibilityMutation.isPending ||
    toggleAnnulMutation.isPending ||
    deleteTaskMutation.isPending

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {canManageSection && (
          <div className="lg:col-span-5">
            <CreateTareaForm
              defaultSeccionId={seccionId}
              isPending={createTaskMutation.isPending}
              onCreateRubrica={(payload, onDone) =>
                createRubricaMutation.mutate(payload, {
                  onSuccess: (created) => onDone?.(created),
                })
              }
              onCreateTask={(payload, resetForm) =>
                createTaskMutation.mutate(
                  { ...payload, seccion: Number(seccionId) },
                  { onSuccess: resetForm },
                )
              }
              rubricas={rubricasQuery.data || []}
            />
          </div>
        )}

        <div
          className={`space-y-6 ${
            canManageSection ? 'lg:col-span-7' : 'lg:col-span-12'
          }`}
        >
          <section className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-extrabold text-ink">
                Tareas de esta sección ({filteredTasks.length} / {sectionTasks.length})
              </h2>
              <span className="rounded-lg bg-subtle px-2.5 py-1 text-[11px] font-semibold text-muted">
                Sección #{seccionId}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-card p-3 shadow-xs">
              <div className="flex flex-wrap gap-1.5">
                {[
                  { id: 'todas', label: 'Todas' },
                  { id: 'entregadas', label: 'Entregadas' },
                  { id: 'no_entregadas', label: 'No entregadas' },
                  ...(canManageSection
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
                placeholder="Buscar tarea..."
                value={taskSearch}
              />
            </div>

            <TareasList
              canManage={canManageSection}
              entregas={entregas}
              isLoading={isLoadingTasks}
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
              Entregas registradas en esta sección ({entregas.length})
            </h2>
            <EntregasPanel
              canGrade={canManageSection}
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
              onMarkInReview={(entregaId) => markInReviewMutation.mutate(entregaId)}
              onReopenDelivery={(entregaId) =>
                reopenDeliveryMutation.mutate(entregaId)
              }
            />
          </section>
        </div>
      </div>

      <SeguimientoEntregasPanel
        isStudent={isStudent}
        seccionId={seccionId}
        tasks={sectionTasks.filter((t) => !t.anulada)}
      />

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
            <strong className="text-ink">{annulTarget?.titulo}</strong>. Dejará de mostrarse a los estudiantes y quedará bloqueada para nuevas entregas.
          </p>
          <div>
            <label className="mb-1 block text-xs font-bold text-ink" htmlFor="sec-motivo-anul-tarea">
              Motivo de anulación (opcional)
            </label>
            <textarea
              className="w-full rounded-xl border border-line bg-subtle px-3 py-2 text-xs text-ink"
              id="sec-motivo-anul-tarea"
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
            <strong className="text-ink">{deleteTarget?.titulo}</strong>? Esta acción eliminará también las entregas asociadas. Si deseas conservar el historial, usa <strong>Ocultar</strong> o <strong>Anular</strong>.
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
