from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils import timezone
from rest_framework import mixins, viewsets, permissions, status
from rest_framework.exceptions import ValidationError
from apps.academico.services import docente_imparte_seccion, secciones_del_usuario, usuario_pertenece_a_seccion
from apps.usuarios.permissions import es_admin, es_docente
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from .models import Anuncio, Foro, TemaForo, MensajeForo
from .serializers import AnuncioSerializer, ForoSerializer, TemaForoSerializer, MensajeForoSerializer
from .models import Conversacion, MensajeDirecto
from .serializers import ConversacionSerializer, MensajeDirectoSerializer
from .services import crear_conversacion, enviar_mensaje_privado, marcar_mensajes_leidos


def _puede_moderar(user, seccion_id):
    """Admin o docente que imparte la seccion."""
    return es_admin(user) or (es_docente(user) and docente_imparte_seccion(user, seccion_id))


class PorSeccionMixin:
    """Limita el queryset a las secciones del usuario y permite filtrar con ?seccion=<id>."""
    seccion_lookup = 'seccion_id'

    def limitar_por_seccion(self, qs):
        ids = secciones_del_usuario(self.request.user)
        if ids is not None:
            qs = qs.filter(**{f'{self.seccion_lookup}__in': ids})
        seccion = self.request.query_params.get('seccion')
        if seccion and seccion.isdigit():
            qs = qs.filter(**{self.seccion_lookup: int(seccion)})
        return qs

    def validar_padre_inmutable(self, serializer, campo):
        nuevo = serializer.validated_data.get(campo)
        if nuevo is not None and nuevo.pk != getattr(serializer.instance, f'{campo}_id'):
            raise ValidationError({campo: 'No se puede mover el elemento a otro contenedor.'})


class AnuncioViewSet(PorSeccionMixin, viewsets.ModelViewSet):
    queryset = Anuncio.objects.all().order_by('-fijado', '-creado_en')
    serializer_class = AnuncioSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return self.limitar_por_seccion(super().get_queryset())

    def perform_create(self, serializer):
        seccion = serializer.validated_data['seccion']
        if not _puede_moderar(self.request.user, seccion.id):
            raise PermissionDenied('Solo el docente de la sección o un administrador puede publicar anuncios.')
        if seccion.anulada:
            raise ValidationError({'seccion': 'La sección está anulada.'})
        serializer.save(autor=self.request.user)

    def perform_update(self, serializer):
        if serializer.instance.autor_id != self.request.user.pk and not es_admin(self.request.user):
            raise PermissionDenied('Solo el autor puede editar este anuncio.')
        self.validar_padre_inmutable(serializer, 'seccion')
        serializer.save()

    def perform_destroy(self, instance):
        if instance.autor_id != self.request.user.pk and not es_admin(self.request.user):
            raise PermissionDenied('Solo el autor puede eliminar este anuncio.')
        instance.delete()


class ForoViewSet(PorSeccionMixin, viewsets.ModelViewSet):
    queryset = Foro.objects.all().order_by('-creado_en')
    serializer_class = ForoSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return self.limitar_por_seccion(super().get_queryset())

    def perform_create(self, serializer):
        seccion = serializer.validated_data['seccion']
        if not _puede_moderar(self.request.user, seccion.id):
            raise PermissionDenied('Solo el docente de la sección o un administrador puede crear foros.')
        if seccion.anulada:
            raise ValidationError({'seccion': 'La sección está anulada.'})
        serializer.save(creado_por=self.request.user)

    def perform_update(self, serializer):
        if serializer.instance.creado_por_id != self.request.user.pk and not es_admin(self.request.user):
            raise PermissionDenied('Solo quien creó el foro puede editarlo.')
        self.validar_padre_inmutable(serializer, 'seccion')
        serializer.save()

    def perform_destroy(self, instance):
        if instance.creado_por_id != self.request.user.pk and not es_admin(self.request.user):
            raise PermissionDenied('Solo quien creó el foro puede eliminarlo.')
        instance.delete()

    @action(detail=True, methods=['get'], url_path='temas')
    def listar_temas(self, request, pk=None):
        """Lista todos los temas/hilos de debate de un foro específico."""
        foro = self.get_object()
        temas = foro.temas.all().order_by('-creado_en')
        serializer = TemaForoSerializer(temas, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


class TemaForoViewSet(PorSeccionMixin, viewsets.ModelViewSet):
    queryset = TemaForo.objects.all().order_by('-creado_en')
    serializer_class = TemaForoSerializer
    permission_classes = [permissions.IsAuthenticated]
    seccion_lookup = 'foro__seccion_id'

    def get_queryset(self):
        qs = self.limitar_por_seccion(super().get_queryset())
        foro = self.request.query_params.get('foro')
        return qs.filter(foro_id=int(foro)) if foro and foro.isdigit() else qs

    def perform_create(self, serializer):
        foro = serializer.validated_data['foro']
        if not usuario_pertenece_a_seccion(self.request.user, foro.seccion_id):
            raise PermissionDenied('Solo los integrantes de la sección pueden participar en este foro.')
        if not foro.activo:
            raise ValidationError({'foro': 'El foro está cerrado.'})
        serializer.save(autor=self.request.user)

    def _puede_editar(self, tema):
        return tema.autor_id == self.request.user.pk or _puede_moderar(self.request.user, tema.foro.seccion_id)

    def perform_update(self, serializer):
        if not self._puede_editar(serializer.instance):
            raise PermissionDenied('Solo el autor o el docente de la sección pueden editar este tema.')
        self.validar_padre_inmutable(serializer, 'foro')
        serializer.save()

    def perform_destroy(self, instance):
        if not self._puede_editar(instance):
            raise PermissionDenied('Solo el autor o el docente de la sección pueden eliminar este tema.')
        instance.delete()

    @action(detail=True, methods=['get'], url_path='mensajes')
    def listar_mensajes(self, request, pk=None):
        """Lista todos los mensajes y respuestas de un tema de foro específico."""
        tema = self.get_object()
        mensajes = tema.mensajes.filter(mensaje_padre__isnull=True).order_by('creado_en')
        serializer = MensajeForoSerializer(mensajes, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


class MensajeForoViewSet(PorSeccionMixin, viewsets.ModelViewSet):
    queryset = MensajeForo.objects.all().order_by('creado_en')
    serializer_class = MensajeForoSerializer
    permission_classes = [permissions.IsAuthenticated]
    seccion_lookup = 'tema__foro__seccion_id'

    def get_queryset(self):
        qs = self.limitar_por_seccion(super().get_queryset())
        tema = self.request.query_params.get('tema')
        return qs.filter(tema_id=int(tema)) if tema and tema.isdigit() else qs

    def perform_create(self, serializer):
        tema = serializer.validated_data['tema']
        if not usuario_pertenece_a_seccion(self.request.user, tema.foro.seccion_id):
            raise PermissionDenied('Solo los integrantes de la sección pueden responder en este foro.')
        if tema.cerrado or not tema.foro.activo:
            raise ValidationError({'tema': 'El tema está cerrado y no admite nuevas respuestas.'})
        padre = serializer.validated_data.get('mensaje_padre')
        if padre is not None and padre.tema_id != tema.pk:
            raise ValidationError({'mensaje_padre': 'La respuesta debe pertenecer al mismo tema.'})
        serializer.save(autor=self.request.user)

    def _puede_editar(self, mensaje):
        return mensaje.autor_id == self.request.user.pk or _puede_moderar(self.request.user, mensaje.tema.foro.seccion_id)

    def perform_update(self, serializer):
        if serializer.instance.autor_id != self.request.user.pk:
            raise PermissionDenied('Solo el autor puede editar su mensaje.')
        self.validar_padre_inmutable(serializer, 'tema')
        serializer.save(editado_en=timezone.now())

    def perform_destroy(self, instance):
        if not self._puede_editar(instance):
            raise PermissionDenied('Solo el autor o el docente de la sección pueden eliminar este mensaje.')
        instance.delete()


class ConversacionViewSet(viewsets.GenericViewSet, mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin):
    """Conversaciones privadas del usuario autenticado (1:1 o grupales)."""
    serializer_class = ConversacionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return (
            Conversacion.objects.filter(participantes__usuario=self.request.user)
            .distinct()
            .order_by('-creado_en')
        )

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            conversacion, creada = crear_conversacion(
                creador=request.user,
                participantes_ids=serializer.validated_data['participantes_ids'],
                titulo=serializer.validated_data.get('titulo'),
            )
        except DjangoValidationError as e:
            return Response({'error': ' '.join(e.messages)}, status=status.HTTP_400_BAD_REQUEST)
        data = self.get_serializer(conversacion).data
        return Response(data, status=status.HTTP_201_CREATED if creada else status.HTTP_200_OK)

    @action(detail=True, methods=['get'], url_path='mensajes')
    def mensajes(self, request, pk=None):
        conversacion = self.get_object()
        qs = conversacion.mensajes.select_related('remitente').order_by('enviado_en')
        return Response(MensajeDirectoSerializer(qs, many=True).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='marcar-leida')
    def marcar_leida(self, request, pk=None):
        conversacion = self.get_object()
        marcados = marcar_mensajes_leidos(conversacion, request.user)
        return Response({'marcados': marcados}, status=status.HTTP_200_OK)


class MensajeDirectoViewSet(mixins.CreateModelMixin, mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    """Mensajes privados cifrados: solo se crean y se leen (no se editan ni se borran)."""
    queryset = MensajeDirecto.objects.all().order_by('enviado_en')
    serializer_class = MensajeDirectoSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        # El usuario solo puede ver los mensajes de las conversaciones donde participa
        usuario = self.request.user
        conversaciones_ids = usuario.participaciones_conversacion.values_list('conversacion_id', flat=True)
        qs = MensajeDirecto.objects.filter(conversacion_id__in=conversaciones_ids).order_by('enviado_en')
        conversacion = self.request.query_params.get('conversacion')
        if conversacion and conversacion.isdigit():
            qs = qs.filter(conversacion_id=int(conversacion))
        return qs

    def create(self, request, *args, **kwargs):
        try:
            mensaje = enviar_mensaje_privado(
                conversacion_id=request.data.get('conversacion'),
                remitente=request.user,
                contenido=request.data.get('contenido'),
            )
        except DjangoValidationError as e:
            return Response({'error': ' '.join(e.messages)}, status=status.HTTP_400_BAD_REQUEST)
        except (ValueError, TypeError):
            return Response({'error': 'Conversación inválida.'}, status=status.HTTP_400_BAD_REQUEST)
        serializer = self.get_serializer(mensaje)
        return Response(serializer.data, status=status.HTTP_201_CREATED)
