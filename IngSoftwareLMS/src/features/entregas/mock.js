// Datos ficticios provisorios. Almacén en memoria para simular borradores y envíos.
const day = 86_400_000
const inDays = (n) => new Date(Date.now() + n * day).toISOString()

const TAREAS = [
  { tarea_id: 9101, titulo: 'Hito 2: Arquitectura y Modelado C4', descripcion: 'Entrega grupal en ZIP con diagramas PlantUML e informe ejecutivo.', fecha_cierre: inDays(3), permite_atrasados: false, curso: 'INF-321 · Ingeniería de Software y Arquitectura' },
  { tarea_id: 9102, titulo: 'Laboratorio 3: Replicación y particionado', descripcion: 'Informe PDF con scripts SQL y capturas del clúster.', fecha_cierre: inDays(5), permite_atrasados: true, curso: 'INF-412 · Bases de Datos Distribuidas' },
  { tarea_id: 9103, titulo: 'Taller 4: Pruebas automatizadas', descripcion: 'Suite de pruebas unitarias con reporte de cobertura.', fecha_cierre: inDays(-2), permite_atrasados: true, curso: 'INF-321 · Ingeniería de Software y Arquitectura' },
  { tarea_id: 9104, titulo: 'Informe de avance 1', descripcion: 'Documento de avance del proyecto de título.', fecha_cierre: inDays(9), permite_atrasados: false, curso: 'INF-501 · Taller de Proyecto' },
]

let nextId = 9500
let entregas = []

export function mockPendientes() {
  const enviadas = new Set(entregas.filter((e) => e.estado === 'ENVIADO').map((e) => e.tarea))
  return TAREAS.filter((t) => !enviadas.has(t.tarea_id))
}

export function mockEntregas() {
  return entregas.map((e) => ({ ...e }))
}

export function mockTarea(id) {
  const t = TAREAS.find((x) => String(x.tarea_id) === String(id))
  return t ? { id: t.tarea_id, titulo: t.titulo, descripcion: t.descripcion, fecha_cierre: t.fecha_cierre, permite_atrasados: t.permite_atrasados, curso: t.curso } : null
}

export function mockGuardarBorrador({ tarea, archivo, comentario }) {
  const tareaInfo = mockTarea(tarea)
  const existing = entregas.find((e) => String(e.tarea) === String(tarea))
  const base = {
    tarea: Number(tarea),
    tarea_detalles: tareaInfo,
    estado: 'BORRADOR',
    archivo: archivo?.name || existing?.archivo || null,
    archivo_tamano: archivo?.size ?? existing?.archivo_tamano ?? null,
    comentario_estudiante: comentario || '',
    fecha_modificacion: new Date().toISOString(),
  }
  if (existing) {
    Object.assign(existing, base)
    return { ...existing }
  }
  const created = { id: nextId += 1, fecha_envio: new Date().toISOString(), fecha_envio_definitivo: null, es_fuera_de_plazo: false, ...base }
  entregas.push(created)
  return { ...created }
}

export function mockConfirmarEnvio(entregaId) {
  const e = entregas.find((x) => String(x.id) === String(entregaId))
  if (!e) throw Object.assign(new Error('Entrega no encontrada'), { response: { status: 404, data: { error: 'Entrega no encontrada.' } } })
  if (!e.archivo) throw Object.assign(new Error('Sin archivo'), { response: { status: 400, data: { error: 'Debes adjuntar un archivo antes de confirmar el envío.' } } })
  e.estado = 'ENVIADO'
  e.fecha_envio_definitivo = new Date().toISOString()
  e.es_fuera_de_plazo = new Date(e.tarea_detalles.fecha_cierre) < new Date()
  return {
    mensaje: '¡Entrega definitiva realizada con éxito!',
    comprobante: {
      id_entrega: e.id,
      tarea: e.tarea_detalles.titulo,
      estudiante: 'Estudiante de prueba',
      archivo: e.archivo,
      estado: e.estado,
      timestamp_oficial: e.fecha_envio_definitivo,
      es_fuera_de_plazo: e.es_fuera_de_plazo,
    },
  }
}
