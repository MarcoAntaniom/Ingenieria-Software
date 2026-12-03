// Utilidades de formato. Zona horaria institucional: Chile continental.
export const INSTITUTIONAL_TZ = 'America/Santiago'

export function maskRut(rut) {
  if (!rut || typeof rut !== 'string') return 'No disponible'
  const clean = rut.replace(/[^0-9kK]/g, '')
  if (clean.length < 2) return 'No disponible'
  const dv = clean.slice(-1).toUpperCase()
  return `••.•••.•••-${dv}`
}

export function formatDateTime(value) {
  if (!value) return 'No disponible'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return String(value)
  return new Intl.DateTimeFormat('es-CL', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: INSTITUTIONAL_TZ,
  }).format(date)
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return ''
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
