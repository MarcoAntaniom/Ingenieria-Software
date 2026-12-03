import re

from django.core.exceptions import ValidationError

_RUT_PATRON = re.compile(r'^(\d{1,2}(?:\.?\d{3}){2}|\d{7,8})-?([\dkK])$')


def calcular_dv_rut(cuerpo):
    """Dígito verificador (módulo 11) del cuerpo numérico de un RUT chileno."""
    suma, factor = 0, 2
    for digito in reversed(str(cuerpo)):
        suma += int(digito) * factor
        factor = 2 if factor == 7 else factor + 1
    resto = 11 - (suma % 11)
    if resto == 11:
        return '0'
    if resto == 10:
        return 'K'
    return str(resto)


def normalizar_rut(valor):
    """Devuelve el RUT como 'NNNNNNNN-D' (sin puntos, DV en mayúscula)."""
    texto = str(valor or '').strip().replace(' ', '')
    coincidencia = _RUT_PATRON.match(texto)
    if not coincidencia:
        raise ValidationError('El RUT debe tener formato 12345678-9 (con o sin puntos).')
    cuerpo = re.sub(r'\D', '', texto[:-1].rstrip('-'))
    dv = coincidencia.group(2).upper()
    return f'{int(cuerpo)}-{dv}'


def validar_rut(valor):
    """Valida formato y dígito verificador; devuelve el RUT normalizado."""
    rut = normalizar_rut(valor)
    cuerpo, dv = rut.split('-')
    if calcular_dv_rut(cuerpo) != dv:
        raise ValidationError('El RUT es inválido: el dígito verificador no coincide.')
    return rut
