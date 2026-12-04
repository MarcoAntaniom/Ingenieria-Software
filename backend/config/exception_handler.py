from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from django.db.models.deletion import ProtectedError, RestrictedError
from django.http import Http404
from rest_framework import status
from rest_framework.exceptions import (
    AuthenticationFailed,
    MethodNotAllowed,
    NotAuthenticated,
    NotFound,
    ParseError,
    PermissionDenied,
    Throttled,
    ValidationError as DRFValidationError,
)
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

FIELD_LABELS = {
    'rut': 'RUT',
    'nombres': 'Nombres',
    'apellidos': 'Apellidos',
    'correo_institucional': 'Correo institucional',
    'password': 'Contraseña',
    'password_hash': 'Contraseña',
    'rol': 'Rol',
    'rol_id': 'Rol',
    'activo': 'Estado activo',
    'usuario': 'Usuario',
    'carrera': 'Carrera',
    'carrera_id': 'Carrera',
    'departamento': 'Departamento',
    'departamento_id': 'Departamento',
    'nivel': 'Nivel',
    'anio_ingreso': 'Año de ingreso',
    'especialidad': 'Especialidad',
    'codigo': 'Código',
    'nombre': 'Nombre',
    'nombre_carrera': 'Nombre de carrera',
    'fecha_inicio': 'Fecha de inicio',
    'fecha_fin': 'Fecha de término',
    'asignatura': 'Asignatura',
    'asignatura_id': 'Asignatura',
    'periodo_academico': 'Período académico',
    'periodo_academico_id': 'Período académico',
    'numero_seccion': 'Número de sección',
    'seccion': 'Sección',
    'seccion_id': 'Sección',
    'docente': 'Docente',
    'docente_id': 'Docente',
    'docentes_ids': 'Docentes',
    'estudiante': 'Estudiante',
    'estudiante_id': 'Estudiante',
    'estado': 'Estado',
    'estado_id': 'Estado',
    'titulo': 'Título',
    'instrucciones': 'Instrucciones',
    'descripcion': 'Descripción',
    'fecha_apertura': 'Fecha de apertura',
    'fecha_limite': 'Fecha límite',
    'fecha_cierre': 'Fecha de cierre',
    'puntaje_maximo': 'Puntaje máximo',
    'rubrica': 'Rúbrica',
    'nota_final': 'Nota final',
    'observaciones_generales': 'Observaciones',
    'archivo': 'Archivo',
    'contenido': 'Contenido',
    'motivo_anulacion': 'Motivo de anulación',
    'es_visible': 'Visibilidad',
    'anulada': 'Anulación',
    'non_field_errors': '',
    'detail': '',
}

EXACT_TRANSLATIONS = {
    'Authentication credentials were not provided.': 'Debes iniciar sesión para realizar esta acción.',
    'Invalid token.': 'Tu sesión no es válida o ha expirado. Inicia sesión nuevamente.',
    'Given token not valid for any token type': 'Tu sesión ha expirado. Inicia sesión nuevamente.',
    'User not found': 'No se encontró la cuenta de usuario asociada a la sesión.',
    'User is inactive': 'Tu cuenta se encuentra inactiva. Contacta al administrador.',
    'You do not have permission to perform this action.': 'No tienes permisos para realizar esta acción.',
    'Not found.': 'El recurso solicitado no existe o no tienes acceso a él.',
    'This field is required.': 'Este campo es obligatorio.',
    'This field may not be blank.': 'Este campo no puede quedar vacío.',
    'This field may not be null.': 'Este campo no puede quedar vacío.',
    'Enter a valid email address.': 'Ingresa un correo electrónico con formato válido.',
    'A valid integer is required.': 'Ingresa un número entero válido.',
    'A valid number is required.': 'Ingresa un valor numérico válido.',
    'This field must be unique.': 'Ya existe un registro con este mismo valor.',
    'The fields asignatura, periodo_academico, numero_seccion must make a unique set.': (
        'Ya existe una sección con ese número para la misma asignatura y período académico.'
    ),
    'The fields seccion, estudiante must make a unique set.': (
        'Este estudiante ya se encuentra inscrito en la sección seleccionada.'
    ),
    'The fields seccion, docente must make a unique set.': (
        'Este docente ya está asignado a esta sección.'
    ),
    'The fields tarea, estudiante must make a unique set.': (
        'Ya existe una entrega registrada para este estudiante en esta tarea.'
    ),
}


def traducir_mensaje(texto):
    if not isinstance(texto, str):
        texto = str(texto)
    clean = texto.strip()
    if not clean:
        return ''

    if clean in EXACT_TRANSLATIONS:
        return EXACT_TRANSLATIONS[clean]

    lower = clean.lower()
    if 'must make a unique set' in lower:
        if 'asignatura' in lower and 'numero_seccion' in lower:
            return 'Ya existe una sección con ese número para la misma asignatura y período académico.'
        if 'seccion' in lower and 'estudiante' in lower:
            return 'Este estudiante ya está inscrito en esta sección.'
        if 'seccion' in lower and 'docente' in lower:
            return 'Este docente ya está asignado a esta sección.'
        return 'Ya existe un registro duplicado con la misma combinación de datos.'

    if 'already exists' in lower or 'ya existe' in lower:
        if 'rut' in lower:
            return 'Ya existe un usuario registrado con ese RUT.'
        if 'correo' in lower:
            return 'Ya existe un usuario registrado con ese correo institucional.'
        if 'codigo' in lower:
            return 'Ya existe un registro con ese código.'
        if 'already exists' in lower:
            return 'Ya existe un registro con ese valor.'

    if 'invalid pk' in lower and 'does not exist' in lower:
        return 'El elemento seleccionado no existe o fue eliminado.'

    if 'datetime has wrong format' in lower:
        return 'El formato de fecha y hora no es válido.'

    if 'date has wrong format' in lower:
        return 'El formato de fecha no es válido (usa AAAA-MM-DD).'

    if 'ensure this value is greater than or equal to' in lower:
        return clean.replace(
            'Ensure this value is greater than or equal to',
            'El valor debe ser mayor o igual a',
        )

    if 'ensure this value is less than or equal to' in lower:
        return clean.replace(
            'Ensure this value is less than or equal to',
            'El valor debe ser menor o igual a',
        )

    if 'ensure this field has no more than' in lower:
        return 'El texto ingresado supera el máximo de caracteres permitido.'

    if 'incorrect type. expected pk value' in lower:
        return 'Debes seleccionar una opción válida de la lista.'

    if 'no ' in lower and 'matches the given query' in lower:
        return 'El elemento solicitado no existe o no tienes permisos para verlo.'

    if 'method' in lower and 'not allowed' in lower:
        return 'Operación no permitida para este recurso.'

    return clean


def formatear_errores_serializer(errors, prefijo=''):
    """
    Convierte `serializer.errors` en una cadena clara en español y en un diccionario
    normalizado con mensajes traducidos.
    """
    mensajes = []
    errores_limpios = {}

    if isinstance(errors, dict):
        for campo, valor in errors.items():
            etiqueta = FIELD_LABELS.get(campo, campo.replace('_', ' ').capitalize())
            if isinstance(valor, list):
                traducidos = [traducir_mensaje(item) for item in valor if str(item).strip()]
                errores_limpios[campo] = traducidos
                for msg in traducidos:
                    mensajes.append(f'{etiqueta}: {msg}' if etiqueta else msg)
            elif isinstance(valor, dict):
                sub_msg, sub_dict = formatear_errores_serializer(valor)
                errores_limpios[campo] = sub_dict
                if sub_msg:
                    mensajes.append(f'{etiqueta}: {sub_msg}' if etiqueta else sub_msg)
            else:
                traducido = traducir_mensaje(valor)
                errores_limpios[campo] = [traducido]
                if traducido:
                    mensajes.append(f'{etiqueta}: {traducido}' if etiqueta else traducido)
    elif isinstance(errors, list):
        traducidos = [traducir_mensaje(item) for item in errors if str(item).strip()]
        mensajes.extend(traducidos)
        errores_limpios['non_field_errors'] = traducidos
    elif errors:
        traducido = traducir_mensaje(errors)
        mensajes.append(traducido)
        errores_limpios['detail'] = [traducido]

    resumen = ' · '.join(dict.fromkeys(m for m in mensajes if m))
    if prefijo and resumen:
        return f'{prefijo}: {resumen}', errores_limpios
    return resumen or prefijo or 'Los datos enviados no son válidos.', errores_limpios


def custom_exception_handler(exc, context):
    if isinstance(exc, (ProtectedError, RestrictedError)):
        return Response(
            {
                'mensaje': (
                    'No se puede eliminar este registro porque tiene elementos asociados '
                    '(inscripciones, tareas, entregas u otros registros). '
                    'Puedes ocultarlo o anularlo en su lugar.'
                ),
                'detail': 'Registro protegido por relaciones activas.',
                'codigo': 'registro_en_uso',
            },
            status=status.HTTP_409_CONFLICT,
        )

    if isinstance(exc, IntegrityError):
        raw = str(exc).lower()
        if 'unique' in raw or 'duplicate' in raw:
            mensaje = 'Ya existe un registro con los mismos datos únicos.'
        elif 'foreign key' in raw or 'restrict' in raw:
            mensaje = (
                'No se puede completar la operación porque el registro está vinculado '
                'a otros datos activos.'
            )
        else:
            mensaje = 'No se pudo guardar por un conflicto de integridad en la base de datos.'
        return Response(
            {
                'mensaje': mensaje,
                'detail': mensaje,
                'codigo': 'error_integridad',
            },
            status=status.HTTP_409_CONFLICT,
        )

    if isinstance(exc, DjangoValidationError):
        detail = exc.message_dict if hasattr(exc, 'message_dict') else exc.messages
        resumen, errores = formatear_errores_serializer(detail)
        return Response(
            {
                'mensaje': resumen,
                'detail': resumen,
                'error': errores,
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    response = drf_exception_handler(exc, context)
    if response is None:
        return None

    if isinstance(exc, (NotAuthenticated, AuthenticationFailed)):
        mensaje = traducir_mensaje(
            response.data.get('detail', 'Debes iniciar sesión para continuar.')
            if isinstance(response.data, dict)
            else str(response.data)
        )
        response.data = {
            'mensaje': mensaje,
            'detail': mensaje,
            'codigo': 'autenticacion_requerida',
        }
        return response

    if isinstance(exc, PermissionDenied):
        mensaje = traducir_mensaje(
            response.data.get('detail', 'No tienes permisos para realizar esta acción.')
            if isinstance(response.data, dict)
            else str(response.data)
        )
        response.data = {
            'mensaje': mensaje,
            'detail': mensaje,
            'codigo': 'permiso_denegado',
        }
        return response

    if isinstance(exc, (Http404, NotFound)):
        mensaje = 'El recurso solicitado no existe o no tienes acceso a él.'
        response.data = {
            'mensaje': mensaje,
            'detail': mensaje,
            'codigo': 'no_encontrado',
        }
        return response

    if isinstance(exc, MethodNotAllowed):
        mensaje = 'El método HTTP utilizado no está permitido en este endpoint.'
        response.data = {
            'mensaje': mensaje,
            'detail': mensaje,
            'codigo': 'metodo_no_permitido',
        }
        return response

    if isinstance(exc, ParseError):
        mensaje = 'El formato de los datos enviados no es válido. Revisa la información e inténtalo de nuevo.'
        response.data = {
            'mensaje': mensaje,
            'detail': mensaje,
            'codigo': 'formato_invalido',
        }
        return response

    if isinstance(exc, Throttled):
        mensaje = 'Has realizado demasiadas solicitudes en poco tiempo. Espera unos segundos e intenta nuevamente.'
        response.data = {
            'mensaje': mensaje,
            'detail': mensaje,
            'codigo': 'demasiadas_solicitudes',
        }
        return response

    if isinstance(exc, DRFValidationError):
        resumen, errores = formatear_errores_serializer(response.data)
        response.data = {
            'mensaje': resumen,
            'detail': resumen,
            'error': errores,
            'codigo': 'validacion',
        }
        return response

    if isinstance(response.data, dict) and 'detail' in response.data:
        mensaje = traducir_mensaje(response.data['detail'])
        response.data['mensaje'] = mensaje
        response.data['detail'] = mensaje

    return response
