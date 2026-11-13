export function SettingsView({ user, activeRole }) {
  const profileFields = [
    ['Nombre', [user?.nombres, user?.apellidos].filter(Boolean).join(' ')],
    ['RUT', user?.rut],
    ['Correo institucional', user?.correo_institucional],
    ['Rol', user?.rol?.nombre || activeRole],
    ['Estado de cuenta', user?.activo == null ? '' : user.activo ? 'Activo' : 'Inactivo'],
  ]

  return (
    <section className="space-y-6">
      <header className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
        <p className="text-xs font-bold uppercase tracking-wider text-[#0B4F6C]">
          Perfil de cuenta
        </p>
        <h1 className="mt-1 text-2xl font-extrabold text-[#1F2937]">
          Datos institucionales
        </h1>
      </header>

      <div className="rounded-2xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
        <dl className="grid gap-5 sm:grid-cols-2">
          {profileFields.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-bold uppercase tracking-wider text-[#64748B]">{label}</dt>
              <dd className="mt-1 text-sm font-semibold text-[#1F2937]">{value || 'No informado por la API'}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 border-t border-[#E2E8F0] pt-4 text-xs text-[#64748B]">
          El backend actual no incluye endpoints para actualizar perfiles ni guardar preferencias.
        </p>
      </div>
    </section>
  )
}
