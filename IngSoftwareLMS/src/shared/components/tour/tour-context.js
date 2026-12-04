import { createContext, useContext } from 'react'

export const TourContext = createContext(null)

export function useTour() {
  const ctx = useContext(TourContext)
  if (!ctx) {
    throw new Error('useTour debe usarse dentro de un TourProvider.')
  }
  return ctx
}
