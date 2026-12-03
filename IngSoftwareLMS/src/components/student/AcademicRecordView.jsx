export function AcademicRecordView({ courses = [], user, onBackToDashboard }) {
  const studentName = [user?.nombres, user?.apellidos].filter(Boolean).join(' ')
  const completedCourses = courses.filter((course) => course.status === 'completed')

  return (
    <section className="space-y-6">
      <header className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-[#0B4F6C]">
            <span aria-hidden="true" className="material-symbols-outlined">
              history_edu
            </span>
            <span className="text-xs font-bold uppercase tracking-wider">
              Inscripciones académicas
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-extrabold text-[#1F2937]">
            Expediente académico
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            {[studentName, user?.rut, user?.correo_institucional].filter(Boolean).join(' · ')}
          </p>
        </div>
        {onBackToDashboard && (
          <button
            className="inline-flex items-center gap-2 self-start rounded-xl border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-bold text-[#4B5563] hover:bg-[#F8FAFC]"
            onClick={onBackToDashboard}
            type="button"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-base">
              arrow_back
            </span>
            Volver al panel
          </button>
        )}
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
            Inscripciones recibidas
          </p>
          <p className="mt-2 text-3xl font-extrabold text-[#0B4F6C]">{courses.length}</p>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
            Inscripciones finalizadas
          </p>
          <p className="mt-2 text-3xl font-extrabold text-[#16856A]">
            {completedCourses.length}
          </p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white p-5">
        <h2 className="mb-4 text-base font-bold text-[#1F2937]">Detalle de inscripciones</h2>
        {courses.length ? (
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#E2E8F0] text-[10px] uppercase tracking-wider text-[#64748B]">
                <th className="pb-3">Código</th>
                <th className="pb-3">Asignatura</th>
                <th className="pb-3">Sección</th>
                <th className="pb-3">Período</th>
                <th className="pb-3">Estado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {courses.map((course) => (
                <tr key={course.id}>
                  <td className="py-3 font-mono font-bold text-[#0B4F6C]">{course.code}</td>
                  <td className="py-3 font-semibold text-[#1F2937]">{course.title}</td>
                  <td className="py-3 text-[#4B5563]">{course.section ?? '—'}</td>
                  <td className="py-3 text-[#4B5563]">{course.period || '—'}</td>
                  <td className="py-3 text-[#4B5563]">{course.enrollmentStatus || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="rounded-xl border border-dashed border-[#CBD5E1] p-5 text-center text-xs text-[#64748B]">
            La API no devolvió inscripciones para esta cuenta.
          </p>
        )}
      </div>
      <p className="text-xs text-[#64748B]">
        El backend no ofrece calificaciones, créditos ni datos históricos del expediente.
      </p>
    </section>
  )
}

export default AcademicRecordView
