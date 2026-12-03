// Datos ficticios provisorios con la forma del serializer real.
const now = Date.now()
const ago = (min) => new Date(now - min * 60_000).toISOString()

export function mockNotificaciones() {
  const results = [
    { id: 9001, titulo: 'Nueva pauta de evaluación sumativa', mensaje: 'El docente subió la rúbrica oficial de Hito 2 en INF-321.', tipo: 'academic', datos: { vista: 'tasks' }, leida: false, creada_en: ago(30), leida_en: null },
    { id: 9002, titulo: 'Plazo próximo a vencer', mensaje: 'Quedan 4 días para entregar el Laboratorio 3 de Bases de Datos Distribuidas.', tipo: 'deadline', datos: { vista: 'pending' }, leida: false, creada_en: ago(180), leida_en: null },
    { id: 9003, titulo: 'Respuesta en foro temático', mensaje: 'Recibiste una respuesta a tu consulta sobre Docker en INF-412.', tipo: 'forum', datos: {}, leida: true, creada_en: ago(1300), leida_en: ago(1200) },
    { id: 9004, titulo: 'Acta de notas cerrada', mensaje: 'El acta del semestre anterior INF-101 fue timbrada.', tipo: 'system', datos: { vista: 'expediente' }, leida: true, creada_en: ago(2900), leida_en: ago(2800) },
  ]
  return { results, count: results.length, next: null, previous: null }
}
