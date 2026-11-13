export function TasksCenterView() {
  return (
    <section className="space-y-6">
      <header className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
        <div className="flex items-center gap-2 text-[#0B4F6C]">
          <span aria-hidden="true" className="material-symbols-outlined">
            assignment_turned_in
          </span>
          <span className="text-xs font-bold uppercase tracking-wider">
            Evaluaciones y entregas
          </span>
        </div>
        <h1 className="mt-1 text-2xl font-extrabold text-[#1F2937]">
          Centro de tareas
        </h1>
      </header>

      <div className="rounded-2xl border border-dashed border-[#CBD5E1] bg-white p-8 text-center">
        <p className="text-sm font-bold text-[#1F2937]">
          No hay tareas disponibles desde la API.
        </p>
        <p className="mt-2 text-xs text-[#64748B]">
          El backend expone la creación de tareas, pero no una ruta para listarlas ni para consultar
          entregas desde esta pantalla.
        </p>
      </div>
    </section>
  )
}
