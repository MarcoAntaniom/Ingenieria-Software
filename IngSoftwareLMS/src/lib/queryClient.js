import { QueryClient } from '@tanstack/react-query'
import { normalizeApiError } from './apiClient'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: true,
      retry: (failureCount, error) => {
        const { kind } = normalizeApiError(error)
        if (['session', 'permission', 'not_found', 'validation'].includes(kind)) return false
        return failureCount < 2
      },
    },
    mutations: { retry: false },
  },
})
