const ALLOWED_RUT_CHARS_RE = /^[0-9.\-\s]+[0-9Kk\s]*$/

export function calculateRutDv(body) {
  let sum = 0
  let multiplier = 2
  for (let i = body.length - 1; i >= 0; i -= 1) {
    sum += Number(body[i]) * multiplier
    multiplier = multiplier === 7 ? 2 : multiplier + 1
  }
  const remainder = 11 - (sum % 11)
  if (remainder === 11) return '0'
  if (remainder === 10) return 'K'
  return String(remainder)
}

export function formatRutWithDots(rawValue = '') {
  const cleaned = String(rawValue)
    .replace(/[^0-9Kk]/g, '')
    .toUpperCase()
    .slice(0, 9)

  if (cleaned.length <= 1) return cleaned
  const body = cleaned.slice(0, -1)
  const dv = cleaned.slice(-1)
  const formattedBody = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
  return `${formattedBody}-${dv}`
}

export function validateRut(value = '') {
  const text = String(value).trim()
  if (!text) {
    return {
      valid: false,
      error: 'El RUT es obligatorio.',
      formatted: '',
      normalized: '',
    }
  }

  if (!ALLOWED_RUT_CHARS_RE.test(text)) {
    return {
      valid: false,
      error:
        'El RUT contiene caracteres no válidos. Usa el formato 12.345.678-5.',
      formatted: text,
      normalized: '',
    }
  }

  const hyphenMatches = text.match(/-/g)
  if (hyphenMatches && hyphenMatches.length > 1) {
    return {
      valid: false,
      error:
        'El RUT debe contener solo un guion antes del dígito verificador.',
      formatted: text,
      normalized: '',
    }
  }

  const compact = text.replace(/\s+/g, '')
  let body
  let dv

  if (compact.includes('-')) {
    const parts = compact.split('-')
    body = parts[0].replace(/\./g, '')
    dv = parts[1] || ''
    if (dv.length !== 1 || !/^[0-9Kk]$/.test(dv)) {
      return {
        valid: false,
        error:
          'El dígito verificador del RUT debe ser un número (0-9) o la letra K.',
        formatted: text,
        normalized: '',
      }
    }
  } else {
    const plain = compact.replace(/\./g, '')
    if (plain.length < 2) {
      return {
        valid: false,
        error: 'El RUT ingresado es demasiado corto. Ejemplo válido: 12.345.678-5.',
        formatted: text,
        normalized: '',
      }
    }
    body = plain.slice(0, -1)
    dv = plain.slice(-1)
  }

  if (!/^\d+$/.test(body)) {
    return {
      valid: false,
      error: 'La parte numérica del RUT solo puede contener dígitos.',
      formatted: text,
      normalized: '',
    }
  }

  const numericBody = Number(body)
  if (body.length < 7 || body.length > 8 || numericBody < 1000000) {
    return {
      valid: false,
      error:
        'El RUT debe tener entre 7 y 8 dígitos antes del guion (ej. 12.345.678-5).',
      formatted: text,
      normalized: '',
    }
  }

  const dvUpper = dv.toUpperCase()
  const expectedDv = calculateRutDv(body)
  if (dvUpper !== expectedDv) {
    return {
      valid: false,
      error:
        'El dígito verificador del RUT no es válido. Verifica que el RUT esté bien escrito.',
      formatted: formatRutWithDots(`${numericBody}${dvUpper}`),
      normalized: '',
    }
  }

  return {
    valid: true,
    error: '',
    formatted: formatRutWithDots(`${numericBody}${dvUpper}`),
    normalized: `${numericBody}-${dvUpper}`,
  }
}
