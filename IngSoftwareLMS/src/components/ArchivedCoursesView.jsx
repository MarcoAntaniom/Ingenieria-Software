import { useState } from 'react'

export function ArchivedCoursesView({ archivedCourses = [] }) {
  const [searchTerm, setSearchTerm] = useState('')
  const normalizedSearch = searchTerm.toLocaleLowerCase('es')
  const filteredCourses = archivedCourses.filter((course) =>
    `${course.title} ${course.code} ${course.period || ''}`
      .toLocaleLowerCase('es')
      .includes(normalizedSearch),
  )

  return (
    <section className="space-y-6">
      <header className="flex flex-col justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0B4F6C]">
            Historial de inscripciones
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-[#1F2937]">
            Inscripciones finalizadas
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            Registros con estado final recibidos desde la API académica.
          </p>
        </div>
        <input
          className="rounded-xl border border-[#E2E8F0] bg-white px-3 py-2 text-xs"
          onChange={(event) => setSearchTerm(event.target.value)}
          placeholder="Buscar por asignatura o período"
          type="search"
          value={searchTerm}
        />
      </header>

      <div className="grid gap-4 md:grid-cols-2">
        {filteredCourses.map((course) => (
          <article className="rounded-2xl border border-[#E2E8F0] bg-white p-5" key={course.id}>
            <p className="font-mono text-xs font-bold text-[#0B4F6C]">
              {course.code} · Sección {course.section ?? '—'}
            </p>
            <h2 className="mt-2 font-bold text-[#1F2937]">{course.title}</h2>
            <p className="mt-1 text-xs text-[#64748B]">Período: {course.period || '—'}</p>
            <p className="mt-1 text-xs text-[#64748B]">
              Estado: {course.enrollmentStatus || '—'}
            </p>
          </article>
        ))}
        {filteredCourses.length === 0 && (
          <p className="rounded-xl border border-dashed border-[#CBD5E1] bg-white p-6 text-center text-xs text-[#64748B]">
            La API no devolvió inscripciones finalizadas para esta cuenta.
          </p>
        )}
      </div>
    </section>
  )
}
