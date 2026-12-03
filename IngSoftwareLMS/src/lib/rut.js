// Validacion de RUT chileno (formato + digito verificador, modulo 11). Misma regla que el backend.
export function calcularDv(cuerpo) {
  let suma = 0
  let factor = 2
  for (const digito of String(cuerpo).split('').reverse()) {
    suma += Number(digito) * factor
    factor = factor === 7 ? 2 : factor + 1
  }
  const resto = 11 - (suma % 11)
  if (resto === 11) return '0'
  if (resto === 10) return 'K'
  return String(resto)
}

const PATRON = /^(\d{1,2}(?:\.?\d{3}){2}|\d{7,8})-?([\dkK])$/

// Devuelve { valido, rut, mensaje }. "rut" queda normalizado como 12345678-5.
export function validarRut(valor) {
  const texto = String(valor ?? '').trim().replace(/\s/g, '')
  const m = PATRON.exec(texto)
  if (!m) return { valido: false, rut: '', mensaje: 'El RUT debe tener formato 12.345.678-5.' }
  const cuerpo = String(Number(texto.slice(0, -1).replace(/[^\d]/g, '')))
  const dv = m[2].toUpperCase()
  if (calcularDv(cuerpo) !== dv) {
    return { valido: false, rut: '', mensaje: 'El RUT es inv\u00e1lido: el d\u00edgito verificador no coincide.' }
  }
  return { valido: true, rut: `${cuerpo}-${dv}`, mensaje: '' }
}
