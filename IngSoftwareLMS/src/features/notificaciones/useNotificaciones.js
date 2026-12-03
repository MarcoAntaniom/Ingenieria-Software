import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useAuth } from '../../contexts/auth-context'
import { refreshAccessToken } from '../../services/api'
import { getAccessToken } from '../../services/session'
import { normalizeApiError } from '../../lib/apiClient'
import { withMockFallback } from '../../lib/provisional'
import { fetchNotificaciones, marcarLeida, marcarTodasLeidas } from './api'
import { mockNotificaciones } from './mock'

export const NOTIFICATIONS_KEY = ['notificaciones']
const MAX_RECONNECTS = 8
const PING_MS = 30_000

const ICONS = { academic: 'assignment', deadline: 'warning', forum: 'forum', system: 'verified', material: 'folder' }

function relativeTime(iso) {
  const diff = Date.now() - new Date(iso).getTime()
  if (!Number.isFinite(diff)) return ''
  const min = Math.round(diff / 60_000)
  if (min < 1) return 'Ahora'
  if (min < 60) return `Hace ${min} min`
  const h = Math.round(min / 60)
  if (h < 24) return `Hace ${h} h`
  return `Hace ${Math.round(h / 24)} d`
}

// Forma que consumen Header y NotificationsView.
export function toViewModel(n) {
  const type = n.tipo || 'system'
  return {
    id: n.id,
    title: n.titulo,
    description: n.mensaje,
    time: relativeTime(n.creada_en),
    createdAt: n.creada_en,
    unread: !n.leida,
    icon: ICONS[type] || 'notifications',
    type,
    data: n.datos || {},
  }
}

function upsert(list, incoming) {
  const idx = list.results.findIndex((n) => n.id === incoming.id)
  if (idx >= 0) {
    const results = [...list.results]
    results[idx] = { ...results[idx], ...incoming }
    return { ...list, results }
  }
  return { ...list, results: [incoming, ...list.results], count: list.count + 1 }
}

function buildWsUrl(token) {
  const base = import.meta.env.VITE_WS_URL
  const origin = base || `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws/notificaciones/`
  return `${origin}?token=${encodeURIComponent(token)}`
}

export function useNotificaciones() {
  const { isAuthenticated } = useAuth()
  const queryClient = useQueryClient()
  const [wsStatus, setWsStatus] = useState('idle') // idle | connecting | open | closed

  const query = useQuery({
    queryKey: NOTIFICATIONS_KEY,
    enabled: isAuthenticated,
    queryFn: () => withMockFallback(fetchNotificaciones, mockNotificaciones),
  })

  const isMock = Boolean(query.data?.isMock)
  const list = query.data?.data

  const patchCache = useCallback(
    (updater) => {
      queryClient.setQueryData(NOTIFICATIONS_KEY, (prev) =>
        prev ? { ...prev, data: updater(prev.data) } : prev,
      )
    },
    [queryClient],
  )

  const readOne = useMutation({
    mutationFn: async (id) => { if (!isMock) await marcarLeida(id) },
    onMutate: (id) => patchCache((l) => ({ ...l, results: l.results.map((n) => (n.id === id ? { ...n, leida: true } : n)) })),
    onError: (error) => {
      toast.error(normalizeApiError(error).message)
      queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY })
    },
  })

  const readAll = useMutation({
    mutationFn: async () => { if (!isMock) await marcarTodasLeidas() },
    onMutate: () => patchCache((l) => ({ ...l, results: l.results.map((n) => ({ ...n, leida: true })) })),
    onError: (error) => {
      toast.error(normalizeApiError(error).message)
      queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY })
    },
  })

  // --- WebSocket: una sola conexión por sesión autenticada ---
  const socketRef = useRef(null)
  useEffect(() => {
    if (!isAuthenticated || query.isLoading || isMock) return undefined
    let closedByUs = false
    let attempts = 0
    let reconnectTimer
    let pingTimer

    const resync = () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY })

    async function connect() {
      const token = getAccessToken()
      if (!token) return
      setWsStatus('connecting')
      let socket
      try {
        socket = new WebSocket(buildWsUrl(token))
      } catch {
        setWsStatus('closed')
        return
      }
      socketRef.current = socket
      socket.onopen = () => {
        attempts = 0
        setWsStatus('open')
        resync() // recupera eventos perdidos mientras no había conexión
        pingTimer = window.setInterval(() => {
          if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type: 'ping' }))
        }, PING_MS)
      }
      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data)
          if (msg?.type === 'notification' && msg.notification?.id != null) {
            patchCache((l) => upsert(l, msg.notification))
          }
        } catch {
          /* mensaje inválido: se ignora */
        }
      }
      socket.onclose = async (event) => {
        window.clearInterval(pingTimer)
        setWsStatus('closed')
        if (closedByUs || attempts >= MAX_RECONNECTS) return
        if (event.code === 4401) {
          try { await refreshAccessToken() } catch { return }
        }
        attempts += 1
        reconnectTimer = window.setTimeout(connect, Math.min(1000 * 2 ** attempts, 30_000))
      }
      socket.onerror = () => socket.close()
    }

    const onVisible = () => { if (document.visibilityState === 'visible') resync() }
    document.addEventListener('visibilitychange', onVisible)
    connect()

    return () => {
      closedByUs = true
      document.removeEventListener('visibilitychange', onVisible)
      window.clearTimeout(reconnectTimer)
      window.clearInterval(pingTimer)
      socketRef.current?.close()
      setWsStatus('idle')
    }
  }, [isAuthenticated, query.isLoading, isMock, queryClient, patchCache])

  const items = useMemo(() => (list?.results || []).map(toViewModel), [list])
  const unreadCount = items.filter((n) => n.unread).length

  return {
    items,
    unreadCount,
    isLoading: query.isLoading,
    error: query.error ? normalizeApiError(query.error) : null,
    isMock,
    mockReason: query.data?.mockReason,
    wsStatus,
    refetch: query.refetch,
    markRead: readOne.mutate,
    markAllRead: readAll.mutate,
    isMarkingAll: readAll.isPending,
  }
}
