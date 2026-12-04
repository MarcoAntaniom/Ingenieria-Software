import { useState } from 'react'
import { toast } from 'sonner'
import { formatRutWithDots, validateRut } from '../../../shared/lib/rut'

export default function CreateUserForm({ roles, onCreateUser, isPending }) {
  const [rut, setRut] = useState('')
  const [rutTouched, setRutTouched] = useState(false)
  const [nombres, setNombres] = useState('')
  const [apellidos, setApellidos] = useState('')
  const [correo, setCorreo] = useState('')
  const [password, setPassword] = useState('')
  const [rolId, setRolId] = useState('')

  const rutCheck = validateRut(rut)
  const showRutError = rutTouched && !rutCheck.valid
  const showRutValid = rutTouched && rutCheck.valid

  function handleRutChange(rawValue) {
    // Permitir escritura fluida limitando caracteres fuera del formato de RUT
    const filtered = rawValue.replace(/[^0-9kK.\-\s]/g, '').slice(0, 14)
    setRut(filtered)
    if (!rutTouched && filtered.length >= 9) {
      setRutTouched(true)
    }
  }

  function handleRutBlur() {
    setRutTouched(true)
    if (rut.trim()) {
      const check = validateRut(rut)
      if (check.valid) {
        setRut(check.formatted)
      } else {
        const cleaned = rut.replace(/[^0-9kK]/g, '')
        if (cleaned.length >= 2) {
          setRut(formatRutWithDots(cleaned))
        }
      }
    }
  }

  function handleSubmit(event) {
    event.preventDefault()
    setRutTouched(true)

    const validation = validateRut(rut)
    if (!validation.valid) {
      toast.error(validation.error)
      return
    }

    onCreateUser(
      {
        rut: validation.normalized,
        nombres: nombres.trim(),
        apellidos: apellidos.trim(),
        correo_institucional: correo.trim(),
        password_hash: password,
        rol_id: Number(rolId),
        activo: true,
      },
      () => {
        setRut('')
        setRutTouched(false)
        setNombres('')
        setApellidos('')
        setCorreo('')
        setPassword('')
      },
    )
  }

  return (
    <form
      className="h-max space-y-3 rounded-xl border border-line bg-card p-5 shadow-xs"
      onSubmit={handleSubmit}
    >
      <h3 className="text-sm font-extrabold text-ink">Registrar Usuario</h3>

      <div>
        <input
          aria-describedby="create-user-rut-feedback"
          aria-invalid={showRutError}
          className={`w-full rounded-lg border bg-subtle px-3 py-2 text-xs transition ${
            showRutError
              ? 'border-rose-400 focus:border-rose-500'
              : showRutValid
                ? 'border-emerald-400 focus:border-emerald-500'
                : 'border-line'
          }`}
          onBlur={handleRutBlur}
          onChange={(e) => handleRutChange(e.target.value)}
          placeholder="RUT chileno (ej. 12.345.678-5)"
          required
          value={rut}
        />
        <div className="mt-1 min-h-4" id="create-user-rut-feedback">
          {showRutError ? (
            <p className="text-[11px] font-semibold text-rose-700" role="alert">
              {rutCheck.error}
            </p>
          ) : showRutValid ? (
            <p className="flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
              <span className="material-symbols-outlined text-sm" aria-hidden="true">
                check_circle
              </span>
              RUT válido ({rutCheck.formatted})
            </p>
          ) : (
            <p className="text-[11px] text-muted">
              Se valida formato y dígito verificador (Módulo 11).
            </p>
          )}
        </div>
      </div>

      <input
        className="w-full rounded-lg border border-line bg-subtle px-3 py-2 text-xs"
        onChange={(e) => setNombres(e.target.value)}
        placeholder="Nombres"
        required
        value={nombres}
      />
      <input
        className="w-full rounded-lg border border-line bg-subtle px-3 py-2 text-xs"
        onChange={(e) => setApellidos(e.target.value)}
        placeholder="Apellidos"
        required
        value={apellidos}
      />
      <input
        className="w-full rounded-lg border border-line bg-subtle px-3 py-2 text-xs"
        onChange={(e) => setCorreo(e.target.value)}
        placeholder="correo@instituto.edu"
        required
        type="email"
        value={correo}
      />
      <input
        className="w-full rounded-lg border border-line bg-subtle px-3 py-2 text-xs"
        onChange={(e) => setPassword(e.target.value)}
        placeholder="Contraseña inicial"
        required
        type="password"
        value={password}
      />
      <div>
        <label className="mb-1 block text-[11px] font-semibold text-muted">
          Rol institucional
        </label>
        {roles.length > 0 ? (
          <select
            className="w-full rounded-lg border border-line bg-subtle px-3 py-2 text-xs"
            onChange={(e) => setRolId(e.target.value)}
            required
            value={rolId}
          >
            <option value="">Selecciona un rol...</option>
            {roles.map((r) => (
              <option key={r.id} value={r.id}>
                #{r.id} — {r.nombre} ({r.codigo})
              </option>
            ))}
          </select>
        ) : (
          <input
            className="w-full rounded-lg border border-line bg-subtle px-3 py-2 text-xs"
            min="1"
            onChange={(e) => setRolId(e.target.value)}
            placeholder="ID de Rol (1=Admin, 2=Docente, 3=Estudiante)"
            required
            type="number"
            value={rolId}
          />
        )}
      </div>
      <button
        className="w-full rounded-xl bg-primary py-2.5 text-xs font-bold text-white disabled:opacity-50"
        disabled={isPending || showRutError}
        type="submit"
      >
        {isPending ? 'Creando...' : 'Crear usuario'}
      </button>
    </form>
  )
}
