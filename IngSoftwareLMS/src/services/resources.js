import api from './api'

function getRows(data) {
  if (Array.isArray(data)) return data

  const rows = data?.datos ?? data?.results ?? data?.items
  return Array.isArray(rows) ? rows : []
}

export async function getCollection(path) {
  const rows = []
  let next = path

  while (next) {
    const { data } = await api.get(next)
    rows.push(...getRows(data))
    next = data?.next || null
  }

  return rows
}

export function getPayload(data) {
  return data?.datos ?? data?.results ?? data
}

export function getApiErrorMessage(error, fallback) {
  const data = error.response?.data
  if (typeof data === 'string') return data

  if (data && typeof data === 'object') {
    const directMessage = [data.detail, data.mensaje, data.error].find(
      (value) => typeof value === 'string',
    )
    if (directMessage) return directMessage

    const validationMessage = Object.values(data)
      .flat()
      .find((value) => typeof value === 'string')
    if (validationMessage) return validationMessage
  }

  return error.message || fallback
}
