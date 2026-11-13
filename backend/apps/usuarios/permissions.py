from rest_framework import permissions


def _codigo_rol(user):
    rol = getattr(user, 'rol', None)
    return (getattr(rol, 'codigo', '') or '').upper()


def es_admin(user):
    return _codigo_rol(user) == 'ADMIN'


def es_docente(user):
    return _codigo_rol(user) == 'DOCENTE'


def es_estudiante(user):
    return _codigo_rol(user) == 'ESTUDIANTE'


class EsAdministrador(permissions.BasePermission):
    """Permite el acceso solo a usuarios con rol ADMIN."""
    message = 'Permiso denegado: se requiere rol de administrador.'

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and es_admin(request.user))
