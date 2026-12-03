// Datos ficticios provisorios (modo de pruebas) para el docente.
const SECCIONES = [
  { id: 9201, numero_seccion: 1, asignatura: { codigo: 'INF-321', nombre: 'Ingeniería de Software y Arquitectura' }, periodo_academico: { codigo: '2026-2' } },
  { id: 9202, numero_seccion: 1, asignatura: { codigo: 'INF-501', nombre: 'Taller de Proyecto' }, periodo_academico: { codigo: '2026-2' } },
]

const day = 86_400_000
let nextId = 9300
let tareas = [
  { id: 9301, titulo: 'Hito 2: Arquitectura y Modelado C4', descripcion: 'Entrega grupal en ZIP.', fecha_cierre: new Date(Date.now() + 3 * day).toISOString(), permite_atrasados: false, aplica_penalizacion_atraso: false, seccion: 9201, entregas: 0 },
]

const curso = (secId) => {
  const s = SECCIONES.find((x) => x.id === Number(secId))
  return s ? `${s.asignatura.codigo} · ${s.asignatura.nombre} · Sec. ${s.numero_seccion}` : null
}
const view = (t) => ({ ...t, curso: curso(t.seccion), creado_en: t.creado_en || new Date().toISOString() })

export const mockSecciones = () => SECCIONES.map((s) => ({ ...s }))
export const mockTareas = () => tareas.map(view)
export const mockTarea = (id) => {
  const t = tareas.find((x) => String(x.id) === String(id))
  if (!t) throw Object.assign(new Error('not found'), { response: { status: 404, data: {} } })
  return view(t)
}
export function mockCrearTarea(p) {
  const t = { ...p, seccion: Number(p.seccion), id: (nextId += 1), entregas: 0, creado_en: new Date().toISOString() }
  tareas.push(t)
  return view(t)
}
export function mockActualizarTarea(id, p) {
  const t = tareas.find((x) => String(x.id) === String(id))
  if (!t) throw Object.assign(new Error('not found'), { response: { status: 404, data: {} } })
  Object.assign(t, p, p.seccion ? { seccion: Number(p.seccion) } : {})
  return view(t)
}
export function mockEliminarTarea(id) {
  tareas = tareas.filter((x) => String(x.id) !== String(id))
}

export const mockEstadoEntregas = (id) => ({
  tarea_id: Number(id),
  total: 0,
  entregadas: 0,
  no_entregadas: 0,
  estudiantes: [],
})
