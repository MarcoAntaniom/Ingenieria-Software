from django.core.exceptions import ValidationError
from django.utils import timezone
from .models import EntregaTarea, Inscripcion, Tarea, SeccionDocente


def estudiante_puede_acceder_a_tarea(usuario, tarea):
    """El estudiante accede a la tarea si está inscrito en su sección (tareas sin sección: no accesibles)."""
    perfil = getattr(usuario, 'perfil_estudiante', None)
    if perfil is None or tarea.seccion_id is None:
        return False
    return Inscripcion.objects.filter(estudiante=perfil, seccion_id=tarea.seccion_id).exists()


def docente_imparte_seccion(usuario, seccion_id):
    perfil = getattr(usuario, 'perfil_docente', None)
    if perfil is None or seccion_id is None:
        return False
    return SeccionDocente.objects.filter(docente=perfil, seccion_id=seccion_id).exists()
from decimal import Decimal

def guardar_borrador_entrega(tarea, estudiante, archivo=None, comentario=None):
    """Permite crear o actualizar un avance sin marcarlo como entregado oficialmente."""
    if isinstance(tarea, Tarea):
        tarea_obj = tarea
    else:
        try:
            tarea_obj = Tarea.objects.get(pk=tarea)
        except (Tarea.DoesNotExist, ValueError, TypeError):
            raise ValidationError("La tarea indicada no existe.")

    if tarea_obj.seccion_id and tarea_obj.seccion.anulada:
        raise ValidationError("La sección de esta tarea fue anulada y no admite entregas.")

    if not estudiante_puede_acceder_a_tarea(estudiante, tarea_obj):
        raise ValidationError("No estás inscrito en la sección de esta tarea.")

    entrega, created = EntregaTarea.objects.get_or_create(
        tarea=tarea_obj,
        estudiante=estudiante,
        defaults={'estado': EntregaTarea.EstadoEntrega.BORRADOR}
    )

    if entrega.estado in (EntregaTarea.EstadoEntrega.ENVIADO, EntregaTarea.EstadoEntrega.EN_REVISION):
        raise ValidationError("La entrega ya ha sido enviada de forma definitiva y no puede modificarse.")

    if archivo:
        entrega.archivo = archivo
    if comentario is not None:
        entrega.comentario_estudiante = comentario

    entrega.save()
    return entrega


def confirmar_envio_definitivo(entrega_id, estudiante):
    """
    Realiza la entrega definitiva, calcula si hay retraso y aplica 
    la penalización del 1% por hora a menos que tenga exención docente.
    """
    try:
        entrega = EntregaTarea.objects.get(id=entrega_id, estudiante=estudiante)
    except EntregaTarea.DoesNotExist:
        raise ValidationError("La entrega o borrador no existe.")

    if entrega.estado in (EntregaTarea.EstadoEntrega.ENVIADO, EntregaTarea.EstadoEntrega.EN_REVISION):
        raise ValidationError("Esta tarea ya cuenta con una entrega definitiva registrada.")

    if not entrega.archivo:
        raise ValidationError("No se puede realizar una entrega definitiva sin adjuntar un archivo.")

    ahora = timezone.now()
    tarea = entrega.tarea

    if tarea.seccion_id and tarea.seccion.anulada:
        raise ValidationError("La sección de esta tarea fue anulada y no admite entregas.")

    # Validar si superó la fecha límite oficial
    if tarea.fecha_cierre and ahora > tarea.fecha_cierre:
        if not tarea.permite_atrasados:
            raise ValidationError("El plazo de entrega ha expirado y la tarea no acepta envíos fuera de plazo.")
        entrega.es_fuera_de_plazo = True

    # Cambiar estado y estampar el timestamp oficial
    entrega.estado = EntregaTarea.EstadoEntrega.ENVIADO
    entrega.fecha_envio_definitivo = ahora
    entrega.save()

    return entrega


def calcular_penalizacion_calificacion(entrega_id, calificacion_obtenida):
    """
    Función para que el docente asigne la nota y el sistema aplique 
    el 1% de descuento por cada hora de atraso (si aplica y no está exento).
    """
    try:
        entrega = EntregaTarea.objects.get(id=entrega_id)
    except EntregaTarea.DoesNotExist:
        raise ValidationError("La entrega no existe.")

    nota_base = Decimal(str(calificacion_obtenida))
    entrega.calificacion_original = nota_base

    # Si no está fuera de plazo o el docente otorgó exención, no hay penalización
    if not entrega.es_fuera_de_plazo or entrega.exonerado_penalizacion or not entrega.tarea.aplica_penalizacion_atraso:
        entrega.calificacion_final = nota_base
    else:
        # Calcular diferencia en horas completas
        diferencia_tiempo = entrega.fecha_envio_definitivo - entrega.tarea.fecha_cierre
        horas_atraso = Decimal(str(diferencia_tiempo.total_seconds() / 3600)).quantize(Decimal('1.'))
        
        if horas_atraso < 0:
            horas_atraso = 0

        # 1% de penalización por cada hora de atraso
        porcentaje_descuento = horas_atraso * Decimal('0.01')
        
        # El descuento no puede superar el 100% (nota mínima 0)
        if porcentaje_descuento > Decimal('1.00'):
            porcentaje_descuento = Decimal('1.00')

        nota_penalizada = nota_base * (Decimal('1.00') - porcentaje_descuento)
        entrega.calificacion_final = max(Decimal('0.00'), nota_penalizada.quantize(Decimal('0.01')))

    entrega.save()
    return entrega

def cambiar_estado_revision(entrega_id, docente):
    """Permite al docente marcar la entrega como 'En revisión'."""
    try:
        entrega = EntregaTarea.objects.get(id=entrega_id)
    except EntregaTarea.DoesNotExist:
        raise ValidationError("La entrega no existe.")

    if entrega.estado != EntregaTarea.EstadoEntrega.ENVIADO:
        raise ValidationError("Solo se pueden revisar entregas que hayan sido enviadas definitivamente.")

    entrega.estado = EntregaTarea.EstadoEntrega.EN_REVISION
    entrega.save()
    return entrega


def reabrir_entrega(entrega_id, docente):
    """Reabre la entrega para que el estudiante pueda modificar su archivo o corregir."""
    try:
        entrega = EntregaTarea.objects.get(id=entrega_id)
    except EntregaTarea.DoesNotExist:
        raise ValidationError("La entrega no existe.")

    # Cambia de estado a REABIERTA permitiendo edición nuevamente
    entrega.estado = EntregaTarea.EstadoEntrega.REABIERTA
    entrega.save()
    return entrega


def secciones_del_usuario(usuario):
    """IDs de las secciones a las que pertenece el usuario. None = todas (administrador)."""
    from apps.usuarios.permissions import es_admin, es_docente
    from .models import SeccionDocente as _SD, Inscripcion as _Ins
    if es_admin(usuario):
        return None
    if es_docente(usuario):
        perfil = getattr(usuario, 'perfil_docente', None)
        return list(_SD.objects.filter(docente=perfil).values_list('seccion_id', flat=True)) if perfil else []
    perfil = getattr(usuario, 'perfil_estudiante', None)
    return list(_Ins.objects.filter(estudiante=perfil).values_list('seccion_id', flat=True)) if perfil else []


def usuario_pertenece_a_seccion(usuario, seccion_id):
    ids = secciones_del_usuario(usuario)
    return ids is None or seccion_id in ids
