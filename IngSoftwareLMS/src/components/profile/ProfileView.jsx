import { usePerfil } from '../../features/perfil/usePerfil'
import { normalizeApiError } from '../../lib/apiClient'
import { maskRut } from '../../lib/format'
import { Alert } from '../feedback/Alert'
import { MockBanner } from '../feedback/MockBanner'

function Field({ label, value }) {
  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3">
      <dt className="text-xs font-semibold uppercase tracking-wide text-[#64748B]">{label}</dt>
      <dd className="mt-1 break-words text-sm font-semibold text-[#1F2937]">{value || 'No disponible'}</dd>
    </div>
  )
}

export function ProfileView({ onBack }) {
  const { data, isLoading, error, refetch } = usePerfil()
  const perfil = data?.data

  return (
    <section aria-labelledby="profile-title" className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#0B4F6C]">Cuenta</p>
          <h1 className="text-2xl font-extrabold text-[#1F2937]" id="profile-title">Mi perfil</h1>
        </div>
        <button
          className="rounded-xl border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-bold text-[#0B4F6C] hover:bg-[#F8FAFC]"
          onClick={onBack}
          type="button"
        >
          Volver al panel
        </button>
      </header>

      {data?.isMock && <MockBanner reason={data.mockReason} />}

      {isLoading && <p className="text-sm text-[#64748B]" role="status">Cargando perfil…</p>}

      {error && (
        <Alert
          action={<button className="text-xs font-bold underline" onClick={() => refetch()} type="button">Reintentar</button>}
          variant="danger"
        >
          {normalizeApiError(error).message}
        </Alert>
      )}

      {perfil && (
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Nombres" value={perfil.nombres} />
            <Field label="Apellidos" value={perfil.apellidos} />
            <Field label="Correo institucional" value={perfil.correo_institucional} />
            <Field label="RUT (enmascarado)" value={maskRut(perfil.rut)} />
            <Field label="Rol" value={perfil.rol?.nombre || perfil.rol?.codigo} />
            <Field label="Estado de la cuenta" value={perfil.activo === false ? 'Inactiva' : 'Activa'} />
          </dl>
          <p className="mt-4 text-xs text-[#64748B]">
            Los datos de identidad son de solo lectura. Para rectificaciones contacta a Registro Curricular.
          </p>
        </div>
      )}
    </section>
  )
}
