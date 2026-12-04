import { useCallback, useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { toast } from 'sonner'
import { useAuth } from '../../../contexts/auth-context'
import { getRoleLabel, getUserRoleCode } from '../../lib/roles'
import {
  getTourStepsForRoleAndPage,
  resolveTourPageKey,
  TOUR_PAGE_LABELS,
} from '../../lib/tourSteps'
import { TourContext } from './tour-context'

const STORAGE_KEY = 'lms_guided_tour_completed_v1'

function readCompletedMap() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeCompletedMap(map) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Silenciar errores de cuota en almacenamiento local
  }
}

function getStorageEntryKey(user, roleCode, pageKey) {
  const uid = user?.id ?? user?.correo_institucional ?? 'anon'
  return `${uid}:${roleCode}:${pageKey}`
}

function computeTooltipPosition(rect) {
  const tooltipWidth = Math.min(360, window.innerWidth - 24)
  const tooltipEstimatedHeight = 230
  const margin = 14

  if (!rect) {
    return {
      top: Math.max(80, Math.round((window.innerHeight - tooltipEstimatedHeight) / 2)),
      left: Math.max(12, Math.round((window.innerWidth - tooltipWidth) / 2)),
      width: tooltipWidth,
    }
  }

  let top = rect.bottom + margin
  if (top + tooltipEstimatedHeight > window.innerHeight - 12) {
    const aboveTop = rect.top - tooltipEstimatedHeight - margin
    top = aboveTop >= 12 ? aboveTop : Math.max(12, window.innerHeight - tooltipEstimatedHeight - 12)
  }

  let left = rect.left + rect.width / 2 - tooltipWidth / 2
  left = Math.max(12, Math.min(left, window.innerWidth - tooltipWidth - 12))

  return {
    top: Math.round(top),
    left: Math.round(left),
    width: tooltipWidth,
  }
}

export function TourProvider({ children }) {
  const { user } = useAuth()
  const location = useLocation()
  const roleCode = getUserRoleCode(user)
  const roleLabel = getRoleLabel(user)
  const pageKey = resolveTourPageKey(location.pathname)
  const pageTitle = TOUR_PAGE_LABELS[pageKey] || 'Campus Virtual'

  const steps = useMemo(
    () => getTourStepsForRoleAndPage(roleCode, pageKey),
    [roleCode, pageKey],
  )

  const [tourState, setTourState] = useState({
    pageKey: null,
    open: false,
    stepIndex: 0,
  })
  const [measured, setMeasured] = useState({
    stepKey: '',
    rect: null,
  })

  const isOpen =
    tourState.open &&
    tourState.pageKey === pageKey &&
    Boolean(user && roleCode && steps.length > 0)
  const stepIndex = isOpen ? tourState.stepIndex : 0
  const activeStep = isOpen ? steps[stepIndex] || null : null
  const currentStepKey = isOpen ? `${pageKey}:${stepIndex}` : ''
  const targetRect =
    isOpen && measured.stepKey === currentStepKey ? measured.rect : null

  const markCurrentPageCompleted = useCallback(() => {
    if (!roleCode) return
    const map = readCompletedMap()
    map[getStorageEntryKey(user, roleCode, pageKey)] = true
    writeCompletedMap(map)
  }, [pageKey, roleCode, user])

  const closeTour = useCallback(() => {
    markCurrentPageCompleted()
    setTourState((prev) => ({ ...prev, open: false }))
  }, [markCurrentPageCompleted])

  const restartCurrentPageTour = useCallback(() => {
    if (!steps.length) {
      toast.info('No hay pasos de tour disponibles en esta vista.')
      return
    }
    const map = readCompletedMap()
    delete map[getStorageEntryKey(user, roleCode, pageKey)]
    writeCompletedMap(map)
    setTourState({ pageKey, open: true, stepIndex: 0 })
  }, [pageKey, roleCode, steps.length, user])

  const resetAllTours = useCallback(() => {
    const map = readCompletedMap()
    const prefix = `${user?.id ?? user?.correo_institucional ?? 'anon'}:`
    for (const key of Object.keys(map)) {
      if (key.startsWith(prefix)) {
        delete map[key]
      }
    }
    writeCompletedMap(map)
    toast.success('Tour reiniciado para todas las páginas.')
    if (steps.length > 0) {
      setTourState({ pageKey, open: true, stepIndex: 0 })
    }
  }, [pageKey, steps.length, user])

  // Auto-iniciar el tour la primera vez que el usuario visita cada página
  useEffect(() => {
    if (!user || !roleCode || steps.length === 0) {
      return undefined
    }
    const map = readCompletedMap()
    const key = getStorageEntryKey(user, roleCode, pageKey)
    if (map[key]) {
      return undefined
    }

    const timer = window.setTimeout(() => {
      setTourState({ pageKey, open: true, stepIndex: 0 })
    }, 500)

    return () => window.clearTimeout(timer)
  }, [pageKey, roleCode, steps.length, user])

  // Localizar y seguir la posición del elemento objetivo
  useEffect(() => {
    if (!isOpen || !activeStep) {
      return undefined
    }

    function measureTarget(shouldScroll = false) {
      if (!activeStep.target) {
        setMeasured({ stepKey: currentStepKey, rect: null })
        return
      }
      const el = document.querySelector(activeStep.target)
      if (!el) {
        setMeasured({ stepKey: currentStepKey, rect: null })
        return
      }
      if (shouldScroll) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' })
      }
      const rect = el.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) {
        setMeasured({ stepKey: currentStepKey, rect: null })
        return
      }
      setMeasured({
        stepKey: currentStepKey,
        rect: {
          top: rect.top,
          left: rect.left,
          width: rect.width,
          height: rect.height,
          bottom: rect.bottom,
          right: rect.right,
        },
      })
    }

    const rafId = window.requestAnimationFrame(() => measureTarget(true))
    const settleTimer = window.setTimeout(() => measureTarget(false), 320)

    const onViewportChange = () => measureTarget(false)
    window.addEventListener('resize', onViewportChange)
    window.addEventListener('scroll', onViewportChange, true)

    return () => {
      window.cancelAnimationFrame(rafId)
      window.clearTimeout(settleTimer)
      window.removeEventListener('resize', onViewportChange)
      window.removeEventListener('scroll', onViewportChange, true)
    }
  }, [activeStep, currentStepKey, isOpen])

  // Navegación por teclado dentro del tour
  useEffect(() => {
    if (!isOpen) return undefined
    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        closeTour()
      } else if (event.key === 'ArrowRight') {
        if (stepIndex + 1 >= steps.length) {
          closeTour()
        } else {
          setTourState((prev) => ({ ...prev, stepIndex: prev.stepIndex + 1 }))
        }
      } else if (event.key === 'ArrowLeft') {
        setTourState((prev) => ({
          ...prev,
          stepIndex: Math.max(0, prev.stepIndex - 1),
        }))
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [closeTour, isOpen, stepIndex, steps.length])

  const contextValue = useMemo(
    () => ({
      isOpen,
      pageKey,
      pageTitle,
      hasSteps: steps.length > 0,
      restartCurrentPageTour,
      resetAllTours,
      closeTour,
    }),
    [closeTour, isOpen, pageKey, pageTitle, resetAllTours, restartCurrentPageTour, steps.length],
  )

  const tooltipPos = computeTooltipPosition(targetRect)
  const isLastStep = stepIndex >= steps.length - 1
  const progressPercent = steps.length > 0 ? Math.round(((stepIndex + 1) / steps.length) * 100) : 100

  return (
    <TourContext.Provider value={contextValue}>
      {children}

      {isOpen && activeStep && (
        <div
          aria-labelledby="guided-tour-title"
          aria-modal="true"
          className="fixed inset-0 z-[100]"
          role="dialog"
        >
          {targetRect ? (
            <div
              className="pointer-events-none fixed rounded-xl ring-2 ring-secondary transition-all duration-200"
              style={{
                top: Math.max(4, targetRect.top - 6),
                left: Math.max(4, targetRect.left - 6),
                width: targetRect.width + 12,
                height: targetRect.height + 12,
                boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.58)',
              }}
            />
          ) : (
            <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-[1px]" />
          )}

          <div className="fixed inset-0" onClick={closeTour} />

          <div
            className="fixed z-[101] rounded-2xl border border-line bg-card p-5 shadow-2xl transition-all duration-200"
            onClick={(e) => e.stopPropagation()}
            style={{
              top: tooltipPos.top,
              left: tooltipPos.left,
              width: tooltipPos.width,
            }}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
                  <span className="material-symbols-outlined text-lg" aria-hidden="true">
                    {activeStep.icon || 'explore'}
                  </span>
                </span>
                <div>
                  <span className="block text-[10px] font-bold uppercase tracking-wider text-secondary">
                    Tour {roleLabel} · {pageTitle}
                  </span>
                  <h2 className="text-sm font-extrabold text-ink" id="guided-tour-title">
                    {activeStep.title}
                  </h2>
                </div>
              </div>
              <button
                aria-label="Cerrar tour"
                className="rounded-lg p-1 text-muted hover:bg-subtle hover:text-ink"
                onClick={closeTour}
                type="button"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-muted">
              {activeStep.content}
            </p>

            <div className="mt-4">
              <div className="mb-1.5 flex items-center justify-between text-[11px] font-semibold text-muted">
                <span>
                  Paso {stepIndex + 1} de {steps.length}
                </span>
                <span>{progressPercent}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-subtle">
                <div
                  className="h-full rounded-full bg-primary transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
              <button
                className="text-[11px] font-semibold text-muted hover:text-ink hover:underline"
                onClick={closeTour}
                type="button"
              >
                Omitir tour
              </button>

              <div className="flex items-center gap-2">
                {stepIndex > 0 && (
                  <button
                    className="rounded-lg border border-line px-3 py-1.5 text-xs font-bold text-ink hover:bg-subtle"
                    onClick={() =>
                      setTourState((prev) => ({
                        ...prev,
                        stepIndex: Math.max(0, prev.stepIndex - 1),
                      }))
                    }
                    type="button"
                  >
                    Anterior
                  </button>
                )}
                <button
                  className="inline-flex items-center gap-1 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-bold text-white hover:bg-primary-dark"
                  onClick={() => {
                    if (isLastStep) {
                      closeTour()
                    } else {
                      setTourState((prev) => ({
                        ...prev,
                        stepIndex: prev.stepIndex + 1,
                      }))
                    }
                  }}
                  type="button"
                >
                  {isLastStep ? 'Finalizar' : 'Siguiente'}
                  {!isLastStep && (
                    <span className="material-symbols-outlined text-sm" aria-hidden="true">
                      arrow_forward
                    </span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </TourContext.Provider>
  )
}
