import { Link } from 'react-router-dom'

export default function CourseCard({
  course,
  canManage = false,
  onEdit,
  onToggleVisibility,
  onToggleAnnul,
  onDelete,
  isBusy = false,
}) {
  const isHidden = !course.esVisible && !course.anulada
  const isAnnulled = Boolean(course.anulada)

  return (
    <article
      className={`flex flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition-transform motion-safe:hover:-translate-y-0.5 motion-safe:hover:shadow-md ${
        isAnnulled
          ? 'border-rose-300 opacity-90'
          : isHidden
            ? 'border-amber-300'
            : 'border-line'
      }`}
    >
      <div
        className={`flex min-h-36 flex-col justify-between bg-gradient-to-br p-4 text-white ${
          isAnnulled ? 'from-slate-700 via-rose-900 to-slate-900' : course.colors
        }`}
      >
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="rounded bg-white/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-secondary-fixed">
              {course.code} · Sec. {course.section}
            </span>
            {isAnnulled ? (
              <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                ANULADA
              </span>
            ) : isHidden ? (
              <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-extrabold text-slate-950">
                OCULTA
              </span>
            ) : null}
          </div>
          <h2
            className="mt-2 truncate text-base font-bold leading-tight"
            title={course.title}
          >
            {course.title}
          </h2>
          <p className="mt-0.5 truncate text-xs text-white/80">
            {course.careerName}
          </p>
        </div>
        <span className="mt-3 inline-flex w-max items-center gap-1 rounded-full bg-secondary-fixed px-2.5 py-0.5 text-[11px] font-bold text-primary">
          <span className="material-symbols-outlined text-sm" aria-hidden="true">
            {isAnnulled
              ? 'block'
              : isHidden
                ? 'visibility_off'
                : course.status === 'completed'
                  ? 'verified'
                  : 'school'}
          </span>
          {course.badge}
        </span>
      </div>

      <div className="flex flex-1 flex-col justify-between gap-3 p-4">
        <div className="space-y-2">
          <div className="flex items-start gap-2.5 rounded-lg bg-subtle p-3">
            <span
              className="material-symbols-outlined shrink-0 text-secondary"
              aria-hidden="true"
            >
              calendar_month
            </span>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-secondary">
                Período Académico
              </p>
              <p className="truncate text-xs font-bold text-ink">{course.period}</p>
              <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-muted">
                <span className="material-symbols-outlined text-sm text-primary" aria-hidden="true">
                  person
                </span>
                <span className="truncate" title={course.teacher}>
                  {course.teacher}
                </span>
              </p>
            </div>
          </div>

          {isAnnulled && course.motivoAnulacion && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-[11px] text-rose-900">
              <strong>Motivo:</strong> {course.motivoAnulacion}
            </p>
          )}
        </div>

        <div className="space-y-2.5 border-t border-line pt-3">
          {canManage && (
            <div className="flex flex-wrap gap-1.5">
              {onEdit && (
                <button
                  className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-bold text-ink transition hover:bg-subtle disabled:opacity-50"
                  disabled={isBusy}
                  onClick={() => onEdit(course)}
                  type="button"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    edit
                  </span>
                  Editar
                </button>
              )}

              {onToggleVisibility && !isAnnulled && (
                <button
                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-950 transition hover:bg-amber-100 disabled:opacity-50"
                  disabled={isBusy}
                  onClick={() => onToggleVisibility(course)}
                  type="button"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    {course.esVisible ? 'visibility_off' : 'visibility'}
                  </span>
                  {course.esVisible ? 'Ocultar' : 'Mostrar'}
                </button>
              )}

              {onToggleAnnul && (
                <button
                  className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition disabled:opacity-50 ${
                    isAnnulled
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
                      : 'border-rose-300 bg-rose-50 text-rose-900 hover:bg-rose-100'
                  }`}
                  disabled={isBusy}
                  onClick={() => onToggleAnnul(course)}
                  type="button"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    {isAnnulled ? 'restore' : 'block'}
                  </span>
                  {isAnnulled ? 'Reactivar' : 'Anular'}
                </button>
              )}

              {onDelete && (
                <button
                  className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1 text-[11px] font-bold text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"
                  disabled={isBusy}
                  onClick={() => onDelete(course)}
                  type="button"
                >
                  <span className="material-symbols-outlined text-sm" aria-hidden="true">
                    delete
                  </span>
                  Eliminar
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-between">
            <span className="text-[11px] text-muted">ID Sección #{course.id}</span>
            <Link
              className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-bold text-primary transition hover:bg-primary hover:text-white"
              to={`/cursos/${course.id}`}
            >
              Abrir aula
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                arrow_forward
              </span>
            </Link>
          </div>
        </div>
      </div>
    </article>
  )
}
