import re
from django.core.exceptions import ValidationError

_RUT_ALLOWED_CHARS_RE = re.compile(r'^[0-9.\-\s]+[0-9Kk\s]*$')


def calcular_dv_rut(cuerpo: str) -> str:
    """Calcula el dígito verificador chileno mediante el algoritmo Módulo 11."""
    suma = 0
    multiplicador = 2
    for digito in reversed(cuerpo):
        suma += int(digito) * multiplicador
        multiplicador = 2 if multiplicador == 7 else multiplicador + 1

    resto = 11 - (suma % 11)
    if resto == 11:
        return '0'
    if resto == 10:
        return 'K'
    return str(resto)


def formatear_rut_con_puntos(cuerpo: str, dv: str) -> str:
    """Formatea un RUT normalizado como XX.XXX.XXX-Y."""
    cuerpo_num = str(int(cuerpo))
    partes = []
    while len(cuerpo_num) > 3:
        partes.append(cuerpo_num[-3:])
        cuerpo_num = cuerpo_num[:-3]
    partes.append(cuerpo_num)
    return f"{'.'.join(reversed(partes))}-{dv.upper()}"


def validar_y_normalizar_rut(valor: str) -> str:
    """
    Valida un RUT chileno (formato, rango 7-8 dígitos y dígito verificador Módulo 11)
    y retorna su forma canónica sin puntos y con guion (ej. '12345678-5', '11111112-K').
    """
    if not isinstance(valor, str) or not valor.strip():
        raise ValidationError('El RUT es obligatorio.')

    texto = valor.strip()
    if not _RUT_ALLOWED_CHARS_RE.match(texto):
        raise ValidationError(
            'El RUT contiene caracteres no válidos. Usa el formato 12.345.678-5 o 12345678-5.'
        )

    if texto.count('-') > 1:
        raise ValidationError(
            'El formato del RUT no es válido. Debe tener un único guion antes del dígito verificador.'
        )

    sin_espacios = texto.replace(' ', '')
    if '-' in sin_espacios:
        parte_cuerpo, dv = sin_espacios.split('-', 1)
        if len(dv) != 1 or dv.upper() not in '0123456789K':
            raise ValidationError(
                'El dígito verificador del RUT debe ser un número (0-9) o la letra K.'
            )
        cuerpo = parte_cuerpo.replace('.', '')
    else:
        limpio = sin_espacios.replace('.', '')
        if len(limpio) < 2:
            raise ValidationError(
                'El RUT ingresado es demasiado corto. Ejemplo válido: 12.345.678-5.'
            )
        cuerpo = limpio[:-1]
        dv = limpio[-1]

    if not cuerpo.isdigit():
        raise ValidationError(
            'La parte numérica del RUT solo puede contener dígitos.'
        )

    if len(cuerpo) < 7 or len(cuerpo) > 8 or int(cuerpo) < 1_000_000:
        raise ValidationError(
            'El RUT debe tener entre 7 y 8 dígitos antes del guion (ej. 12.345.678-5).'
        )

    dv_upper = dv.upper()
    dv_esperado = calcular_dv_rut(cuerpo)
    if dv_upper != dv_esperado:
        raise ValidationError(
            'El dígito verificador del RUT no es válido. Verifica que el RUT esté bien escrito.'
        )

    return f'{int(cuerpo)}-{dv_upper}'


def validar_rut_chileno(valor: str) -> None:
    """Validador de campo Django para modelos y formularios."""
    validar_y_normalizar_rut(valor)
