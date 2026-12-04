import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { exportarNotas } from '../api/evaluacionesApi'

export default function ExportGradesButton({
  seccionId = null,
  label = 'Exportar notas',
  subtitle = 'Descarga en CSV o Excel (.xlsx)',
  variant = 'default',
  dataTour,
}) {
  const [open, setOpen] = useState(false)
  const [downloadingFormat, setDownloadingFormat] = useState(null)
  const wrapperRef = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    function handleOutsideClick(event) {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setOpen(false)
      }
    }
    function handleEscape(event) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutsideClick)
    window.addEventListener('keydown', handleEscape)
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick)
      window.removeEventListener('keydown', handleEscape)
    }
  }, [open])

  async function handleExport(formato) {
    setOpen(false)
    setDownloadingFormat(formato)
    try {
      const fileName = await exportarNotas({ formato, seccion: seccionId })
      toast.success(`Archivo exportado correctamente: ${fileName}`)
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'No se pudieron exportar las notas.',
      )
    } finally {
      setDownloadingFormat(null)
    }
  }

  const isBusy = Boolean(downloadingFormat)
  const buttonClasses =
    variant === 'hero'
      ? 'inline-flex items-center gap-1.5 rounded-xl bg-white/15 px-4 py-2.5 text-xs font-bold text-white backdrop-blur-xs transition hover:bg-white/25 disabled:opacity-60'
      : 'inline-flex items-center gap-1.5 rounded-xl border border-primary/30 bg-primary/10 px-3.5 py-2 text-xs font-bold text-primary transition hover:bg-primary hover:text-white disabled:opacity-60'

  return (
    <div className="relative inline-block" data-tour={dataTour} ref={wrapperRef}>
      <button
        aria-expanded={open}
        aria-haspopup="menu"
        className={buttonClasses}
        disabled={isBusy}
        onClick={() => setOpen((prev) => !prev)}
        type="button"
      >
        <span className="material-symbols-outlined text-base" aria-hidden="true">
          {isBusy ? 'hourglass_top' : 'download'}
        </span>
        <span>
          {isBusy
            ? `Exportando ${downloadingFormat.toUpperCase()}...`
            : label}
        </span>
        <span className="material-symbols-outlined text-sm" aria-hidden="true">
          expand_more
        </span>
      </button>

      {open && (
        <div
          className="absolute right-0 z-40 mt-2 w-64 overflow-hidden rounded-xl border border-line bg-card p-1.5 text-left text-ink shadow-xl"
          role="menu"
        >
          <p className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">
            {subtitle}
          </p>

          <button
            className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-subtle"
            onClick={() => handleExport('xlsx')}
            role="menuitem"
            type="button"
          >
            <span className="material-symbols-outlined mt-0.5 text-lg text-emerald-700" aria-hidden="true">
              table_view
            </span>
            <span>
              <span className="block text-xs font-bold text-ink">
                Exportar en Excel (.xlsx)
              </span>
              <span className="block text-[11px] text-muted">
                Incluye hoja de detalle y resumen de promedios
              </span>
            </span>
          </button>

          <button
            className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition hover:bg-subtle"
            onClick={() => handleExport('csv')}
            role="menuitem"
            type="button"
          >
            <span className="material-symbols-outlined mt-0.5 text-lg text-primary" aria-hidden="true">
              csv
            </span>
            <span>
              <span className="block text-xs font-bold text-ink">
                Exportar en CSV (.csv)
              </span>
              <span className="block text-[11px] text-muted">
                Compatible con Excel, LibreOffice y Google Sheets
              </span>
            </span>
          </button>
        </div>
      )}
    </div>
  )
}
