from django.core.exceptions import ValidationError
from django.db import transaction
from .models import Conversacion, ParticipanteConversacion, MensajeDirecto, LecturaMensaje
from .crypto import cifrar_mensaje, descifrar_mensaje

def enviar_mensaje_privado(conversacion_id, remitente, contenido):
    """Cifra y envía un mensaje dentro de una conversación privada."""
    try:
        conversacion = Conversacion.objects.get(id=conversacion_id)
    except Conversacion.DoesNotExist:
        raise ValidationError("La conversación no existe.")

    # Verificar que el remitente sea participante activo de la conversación
    es_participante = ParticipanteConversacion.objects.filter(
        conversacion=conversacion, 
        usuario=remitente
    ).exists()

    if not es_participante:
        raise ValidationError("No tienes permisos para enviar mensajes en esta conversación.")

    if not contenido or not contenido.strip():
        raise ValidationError("El mensaje no puede estar vacío.")

    # Cifrar contenido antes de guardarlo
    contenido_cifrado = cifrar_mensaje(contenido)

    mensaje = MensajeDirecto.objects.create(
        conversacion=conversacion,
        remitente=remitente,
        contenido=contenido_cifrado
    )

    return mensaje

def crear_conversacion(creador, participantes_ids, titulo=None):
    """Crea una conversacion privada. Con un solo invitado reutiliza la 1:1 existente."""
    ids = sorted(set(participantes_ids) - {creador.pk})
    if not ids:
        raise ValidationError("Debes invitar al menos a otro usuario.")
    es_grupal = len(ids) > 1

    if not es_grupal:
        existente = (
            Conversacion.objects.filter(es_grupal=False, participantes__usuario_id=creador.pk)
            .filter(participantes__usuario_id=ids[0])
            .first()
        )
        if existente:
            return existente, False

    with transaction.atomic():
        conversacion = Conversacion.objects.create(
            es_grupal=es_grupal,
            titulo=(titulo or '').strip() or None if es_grupal else None,
            creado_por=creador,
        )
        ParticipanteConversacion.objects.create(conversacion=conversacion, usuario=creador, es_administrador=True)
        ParticipanteConversacion.objects.bulk_create(
            [ParticipanteConversacion(conversacion=conversacion, usuario_id=uid) for uid in ids]
        )
    return conversacion, True


def marcar_mensajes_leidos(conversacion, usuario):
    """Registra la lectura de los mensajes ajenos aun no leidos por el usuario."""
    pendientes = (
        MensajeDirecto.objects.filter(conversacion=conversacion)
        .exclude(remitente=usuario)
        .exclude(lecturas__usuario=usuario)
    )
    LecturaMensaje.objects.bulk_create(
        [LecturaMensaje(mensaje=m, usuario=usuario) for m in pendientes], ignore_conflicts=True
    )
    return pendientes.count()
