from django.shortcuts import render
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework.exceptions import ValidationError as DRFValidationError
from rest_framework import status, viewsets, generics, permissions
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.exceptions import PermissionDenied
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Q

from apps.usuarios.permissions import es_admin, es_docente, es_estudiante
from .validators import validar_tamanio_archivo, validador_extensiones

from .models import (
    AnuncioAcademico,
    Asignatura,
    Carrera,
    Departamento,
    EntregaAcademica,
    EstadoInscripcion,
    Inscripcion,
    PeriodoAcademico,
    Seccion,
    SeccionDocente,
    Tarea,
    EntregaTarea,
)
from .serializers import (
    AnuncioAcademicoSerializer,
    AsignaturaSerializer,
    CarreraSerializer,
    DepartamentoSerializer,
    EntregaAcademicaSerializer,
    EstadoInscripcionSerializer,
    InscripcionSerializer,
    PeriodoAcademicoSerializer,
    SeccionDocenteSerializer,
    SeccionSerializer,
    TareaSerializer,
    EntregaTareaSerializer,
)
from .services import (
    docente_imparte_seccion,
    guardar_borrador_entrega, 
    confirmar_envio_definitivo, 
    cambiar_estado_revision, 
    reabrir_entrega
)


ESTADOS_ENTREGA_DEFINITIVA = (EntregaTarea.EstadoEntrega.ENVIADO, EntregaTarea.EstadoEntrega.EN_REVISION)


class EntregaAcademicaListCreateView(generics.ListCreateAPIView):
    queryset = EntregaAcademica.objects.all().order_by('id')
    serializer_class = EntregaAcademicaSerializer
    permission_classes = [permissions.IsAuthenticated]


class EntregaAcademicaDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = EntregaAcademica.objects.all()
    serializer_class = EntregaAcademicaSerializer
    permission_classes = [permissions.IsAuthenticated]


class AnuncioAcademicoListCreateView(generics.ListCreateAPIView):
    queryset = AnuncioAcademico.objects.all()
    serializer_class = AnuncioAcademicoSerializer
    permission_classes = [permissions.IsAuthenticated]

    def perform_create(self, serializer):
        serializer.save(autor=self.request.user)


class AnuncioAcademicoDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = AnuncioAcademico.objects.all()
    serializer_class = AnuncioAcademicoSerializer
    permission_classes = [permissions.IsAuthenticated]


class EsDocenteOAdministradorParaEscribir(permissions.BasePermission):
    """Lectura para cualquier usuario autenticado; escritura solo docentes y administradores."""
    message = 'Solo docentes o administradores pueden crear o modificar tareas.'

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        if request.method in permissions.SAFE_METHODS:
            return True
        return es_docente(user) or es_admin(user)


def tareas_visibles(user):
    """Tareas que el usuario puede ver según su rol (el servidor es la autoridad)."""
    qs = Tarea.objects.select_related('seccion__asignatura', 'creado_por').order_by('fecha_cierre', 'id')
    if es_admin(user):
        return qs
    if es_docente(user):
        perfil = getattr(user, 'perfil_docente', None)
        if perfil is None:
            return qs.none()
        return qs.filter(seccion__docentes_asignados__docente=perfil).distinct()
    perfil = getattr(user, 'perfil_estudiante', None)
    if perfil is None:
        return qs.none()
    return qs.filter(seccion__inscripciones__estudiante=perfil).distinct()


class TareaListCreateView(generics.ListCreateAPIView):
    serializer_class = TareaSerializer
    permission_classes = [EsDocenteOAdministradorParaEscribir]

    def get_queryset(self):
        qs = tareas_visibles(self.request.user)
        seccion = self.request.query_params.get('seccion')
        if seccion and seccion.isdigit():
            qs = qs.filter(seccion_id=int(seccion))

        texto = (self.request.query_params.get('q') or '').strip()
        if texto:
            qs = qs.filter(Q(titulo__icontains=texto) | Q(descripcion__icontains=texto))

        # Rango de fechas de cierre: ?fecha_desde=AAAA-MM-DD&fecha_hasta=AAAA-MM-DD (combinable con los demás filtros).
        for parametro, lookup in (('fecha_desde', 'fecha_cierre__date__gte'), ('fecha_hasta', 'fecha_cierre__date__lte')):
            valor = self.request.query_params.get(parametro)
            if valor:
                fecha = parse_date(valor)
                if fecha is None:
                    raise DRFValidationError({parametro: 'Usa el formato AAAA-MM-DD.'})
                qs = qs.filter(**{lookup: fecha})

        # Filtro para estudiantes: ?estado_entrega=entregada|no_entregada (segun sus propias entregas).
        estado = (self.request.query_params.get('estado_entrega') or '').lower()
        if estado in ('entregada', 'no_entregada') and es_estudiante(self.request.user):
            entregadas = EntregaTarea.objects.filter(
                estudiante=self.request.user,
                estado__in=ESTADOS_ENTREGA_DEFINITIVA,
            ).values('tarea_id')
            qs = qs.filter(id__in=entregadas) if estado == 'entregada' else qs.exclude(id__in=entregadas)
        return qs

    def perform_create(self, serializer):
        user = self.request.user
        seccion = serializer.validated_data.get('seccion')
        if not es_admin(user) and not docente_imparte_seccion(user, seccion.id):
            raise PermissionDenied('Solo puedes crear tareas en secciones que impartes.')
        serializer.save(creado_por=user)


class TareaDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = TareaSerializer
    permission_classes = [EsDocenteOAdministradorParaEscribir]

    def get_queryset(self):
        return tareas_visibles(self.request.user)

    def perform_update(self, serializer):
        user = self.request.user
        seccion = serializer.validated_data.get('seccion', serializer.instance.seccion)
        if seccion is not None and not es_admin(user) and not docente_imparte_seccion(user, seccion.id):
            raise PermissionDenied('Solo puedes asignar tareas a secciones que impartes.')
        serializer.save()

    def destroy(self, request, *args, **kwargs):
        tarea = self.get_object()
        if tarea.entregas.exists():
            return Response(
                {'error': 'No se puede eliminar una tarea que ya tiene entregas de estudiantes.'},
                status=status.HTTP_409_CONFLICT,
            )
        return super().destroy(request, *args, **kwargs)


class TareaEstadoEntregasView(generics.GenericAPIView):
    """Docente/admin: estudiantes de la seccion que entregaron o no la tarea.

    GET /tareas/<id>/estado-entregas/?estado=entregada|no_entregada
    """
    permission_classes = [IsAuthenticated]
    serializer_class = TareaSerializer

    def get_queryset(self):
        return tareas_visibles(self.request.user)

    def get(self, request, pk):
        if not (es_admin(request.user) or es_docente(request.user)):
            raise PermissionDenied('Solo docentes o administradores pueden consultar las entregas de una tarea.')
        tarea = self.get_object()
        if tarea.seccion_id is None:
            return Response({'error': 'La tarea no tiene sección asociada.'}, status=status.HTTP_400_BAD_REQUEST)

        entregas = {
            e.estudiante_id: e
            for e in EntregaTarea.objects.filter(tarea=tarea, estado__in=ESTADOS_ENTREGA_DEFINITIVA)
        }
        inscripciones = Inscripcion.objects.filter(seccion_id=tarea.seccion_id).select_related('estudiante__usuario')
        filas = []
        for ins in inscripciones:
            usuario = ins.estudiante.usuario
            entrega = entregas.get(usuario.id)
            filas.append({
                'estudiante_id': usuario.id,
                'nombre': _nombre_completo(usuario),
                'entregada': entrega is not None,
                'estado': entrega.estado if entrega else 'NO_ENTREGADA',
                'fecha_envio_definitivo': entrega.fecha_envio_definitivo if entrega else None,
                'es_fuera_de_plazo': entrega.es_fuera_de_plazo if entrega else None,
            })

        estado = (request.query_params.get('estado') or '').lower()
        if estado == 'entregada':
            filas = [f for f in filas if f['entregada']]
        elif estado == 'no_entregada':
            filas = [f for f in filas if not f['entregada']]
        return Response({
            'tarea_id': tarea.id,
            'total': len(filas),
            'entregadas': sum(1 for f in filas if f['entregada']),
            'no_entregadas': sum(1 for f in filas if not f['entregada']),
            'estudiantes': filas,
        }, status=status.HTTP_200_OK)


class MisSeccionesView(generics.ListAPIView):
    """Secciones del usuario: las que imparte el docente, las inscritas del estudiante o todas (admin)."""
    serializer_class = SeccionSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        user = self.request.user
        qs = Seccion.objects.select_related('asignatura', 'periodo_academico').order_by('-periodo_academico__activo', 'asignatura__codigo', 'numero_seccion')
        if es_admin(user):
            return qs
        if es_docente(user):
            perfil = getattr(user, 'perfil_docente', None)
            return qs.filter(docentes_asignados__docente=perfil).distinct() if perfil else qs.none()
        perfil = getattr(user, 'perfil_estudiante', None)
        return qs.filter(inscripciones__estudiante=perfil).distinct() if perfil else qs.none()


class CarreraListCreateView(generics.ListCreateAPIView):
    queryset = Carrera.objects.all().order_by('id')
    serializer_class = CarreraSerializer
    permission_classes = [permissions.IsAuthenticated]


class CarreraDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Carrera.objects.all()
    serializer_class = CarreraSerializer
    permission_classes = [permissions.IsAuthenticated]


class DepartamentoListCreateView(generics.ListCreateAPIView):
    queryset = Departamento.objects.all().order_by('id')
    serializer_class = DepartamentoSerializer
    permission_classes = [permissions.IsAuthenticated]


class DepartamentoDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Departamento.objects.all()
    serializer_class = DepartamentoSerializer
    permission_classes = [permissions.IsAuthenticated]


class PeriodoAcademicoListCreateView(generics.ListCreateAPIView):
    queryset = PeriodoAcademico.objects.all().order_by('id')
    serializer_class = PeriodoAcademicoSerializer
    permission_classes = [permissions.IsAuthenticated]


class PeriodoAcademicoDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = PeriodoAcademico.objects.all()
    serializer_class = PeriodoAcademicoSerializer
    permission_classes = [permissions.IsAuthenticated]


class EstadoInscripcionListCreateView(generics.ListCreateAPIView):
    queryset = EstadoInscripcion.objects.all().order_by('id')
    serializer_class = EstadoInscripcionSerializer
    permission_classes = [permissions.IsAuthenticated]


class EstadoInscripcionDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = EstadoInscripcion.objects.all()
    serializer_class = EstadoInscripcionSerializer
    permission_classes = [permissions.IsAuthenticated]


class AsignaturaListCreateView(generics.ListCreateAPIView):
    queryset = Asignatura.objects.select_related('carrera').all().order_by('id')
    serializer_class = AsignaturaSerializer
    permission_classes = [permissions.IsAuthenticated]


class AsignaturaDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Asignatura.objects.select_related('carrera').all()
    serializer_class = AsignaturaSerializer
    permission_classes = [permissions.IsAuthenticated]


class EsAdministradorParaEscribir(permissions.BasePermission):
    """Lectura para cualquier usuario autenticado; escritura solo administradores."""
    message = 'Solo los administradores pueden gestionar secciones y la asignación de docentes.'

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        return request.method in permissions.SAFE_METHODS or es_admin(user)


class SeccionListCreateView(generics.ListCreateAPIView):
    serializer_class = SeccionSerializer
    permission_classes = [EsAdministradorParaEscribir]

    def get_queryset(self):
        qs = Seccion.objects.select_related('asignatura', 'periodo_academico').order_by('id')
        # Filtros: ?anulada=true|false, ?asignatura=<id>, ?periodo=<id>
        anulada = self.request.query_params.get('anulada')
        if anulada is not None and anulada.lower() in ('true', 'false'):
            qs = qs.filter(anulada=anulada.lower() == 'true')
        for parametro, campo in (('asignatura', 'asignatura_id'), ('periodo', 'periodo_academico_id')):
            valor = self.request.query_params.get(parametro)
            if valor and valor.isdigit():
                qs = qs.filter(**{campo: int(valor)})
        return qs


class SeccionDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Seccion.objects.select_related('asignatura', 'periodo_academico').all()
    serializer_class = SeccionSerializer
    permission_classes = [EsAdministradorParaEscribir]

    def destroy(self, request, *args, **kwargs):
        seccion = self.get_object()
        if seccion.tareas.exists() or seccion.inscripciones.exists():
            return Response(
                {'error': 'La sección tiene tareas o inscripciones. Anúlala en lugar de eliminarla.'},
                status=status.HTTP_409_CONFLICT,
            )
        return super().destroy(request, *args, **kwargs)


class SeccionAnularView(generics.GenericAPIView):
    """Anulación lógica de una sección: se conserva el historial y se bloquean nuevas tareas y entregas."""
    queryset = Seccion.objects.select_related('asignatura', 'periodo_academico')
    serializer_class = SeccionSerializer
    permission_classes = [EsAdministradorParaEscribir]

    def post(self, request, pk):
        seccion = self.get_object()
        if seccion.anulada:
            return Response({'error': 'La sección ya está anulada.'}, status=status.HTTP_409_CONFLICT)
        seccion.anulada = True
        seccion.anulada_en = timezone.now()
        seccion.save(update_fields=['anulada', 'anulada_en'])
        return Response(
            {'mensaje': 'Sección anulada correctamente.', 'data': self.get_serializer(seccion).data},
            status=status.HTTP_200_OK,
        )


class SeccionDocenteListCreateView(generics.ListCreateAPIView):
    queryset = SeccionDocente.objects.select_related('seccion', 'docente').all().order_by('id')
    serializer_class = SeccionDocenteSerializer
    permission_classes = [EsAdministradorParaEscribir]


class SeccionDocenteDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = SeccionDocente.objects.select_related('seccion', 'docente').all()
    serializer_class = SeccionDocenteSerializer
    permission_classes = [EsAdministradorParaEscribir]


class InscripcionListCreateView(generics.ListCreateAPIView):
    serializer_class = InscripcionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        usuario = self.request.user
        qs = Inscripcion.objects.select_related(
            'seccion__asignatura', 
            'seccion__periodo_academico', 
            'estudiante', 
            'estado'
        )
        
        # Si el usuario conectado es estudiante, retorna únicamente sus inscripciones
        if hasattr(usuario, 'perfil_estudiante'):
            return qs.filter(estudiante=usuario.perfil_estudiante).order_by('id')
            
        # Comportamiento por defecto (ej. para un Administrador)
        return qs.all().order_by('id')



class InscripcionDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = InscripcionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        usuario = self.request.user
        qs = Inscripcion.objects.select_related(
            'seccion__asignatura', 
            'seccion__periodo_academico', 
            'estudiante', 
            'estado'
        )
        
        # Si el usuario conectado es estudiante, restringe el acceso únicamente a SUS inscripciones
        if hasattr(usuario, 'perfil_estudiante'):
            return qs.filter(estudiante=usuario.perfil_estudiante)
            
        # Comportamiento por defecto (ej. para un Administrador que necesite editar cualquier inscripción)
        return qs.all()


def _mensaje_error(exc):
    if isinstance(exc, DjangoValidationError):
        return ' '.join(exc.messages)
    return str(exc)


def _nombre_completo(user):
    return f'{getattr(user, "nombres", "")} {getattr(user, "apellidos", "")}'.strip() or str(user)


def _puede_gestionar_entrega(user, entrega):
    if es_admin(user):
        return True
    return es_docente(user) and docente_imparte_seccion(user, entrega.tarea.seccion_id)


class EntregaTareaViewSet(viewsets.ModelViewSet):
    """Entregas de tareas. Solo lectura + acciones; la edición directa está deshabilitada."""
    serializer_class = EntregaTareaSerializer
    permission_classes = [IsAuthenticated]
    http_method_names = ['get', 'post', 'head', 'options']

    def get_queryset(self):
        user = self.request.user
        qs = EntregaTarea.objects.select_related('tarea__seccion__asignatura').order_by('-fecha_modificacion')
        if es_admin(user):
            return qs
        if es_docente(user):
            perfil = getattr(user, 'perfil_docente', None)
            if perfil is None:
                return qs.none()
            return qs.filter(tarea__seccion__docentes_asignados__docente=perfil).distinct()
        # Los estudiantes solo ven sus propias entregas/borradores
        return qs.filter(estudiante=user)

    def create(self, request, *args, **kwargs):
        return Response(
            {'error': 'Usa guardar-borrador para crear o actualizar una entrega.'},
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    @action(detail=False, methods=['post'], url_path='guardar-borrador')
    def guardar_borrador(self, request):
        if not es_estudiante(request.user):
            raise PermissionDenied('Solo los estudiantes pueden entregar tareas.')
        tarea_id = request.data.get('tarea')
        archivo = request.FILES.get('archivo')
        comentario = request.data.get('comentario_estudiante', '')

        if not tarea_id:
            return Response({'tarea': 'Debes indicar la tarea.'}, status=status.HTTP_400_BAD_REQUEST)
        try:
            if archivo:
                validador_extensiones(archivo)
                validar_tamanio_archivo(archivo)
            borrador = guardar_borrador_entrega(
                tarea=tarea_id,
                estudiante=request.user,
                archivo=archivo,
                comentario=comentario,
            )
        except DjangoValidationError as e:
            return Response({'error': _mensaje_error(e), 'archivo': _mensaje_error(e) if archivo else None}, status=status.HTTP_400_BAD_REQUEST)
        return Response(self.get_serializer(borrador).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='confirmar-envio')
    def confirmar_envio(self, request, pk=None):
        if not es_estudiante(request.user):
            raise PermissionDenied('Solo los estudiantes pueden entregar tareas.')
        try:
            entrega = confirmar_envio_definitivo(entrega_id=pk, estudiante=request.user)
        except DjangoValidationError as e:
            return Response({'error': _mensaje_error(e)}, status=status.HTTP_400_BAD_REQUEST)

        # Comprobante con marca de tiempo oficial para el estudiante
        comprobante = {
            "mensaje": "¡Entrega definitiva realizada con éxito!",
            "comprobante": {
                "id_entrega": entrega.id,
                "tarea": entrega.tarea.titulo,
                "estudiante": _nombre_completo(request.user),
                "archivo": entrega.archivo.name if entrega.archivo else None,
                "estado": entrega.estado,
                "timestamp_oficial": entrega.fecha_envio_definitivo.isoformat(),
                "es_fuera_de_plazo": entrega.es_fuera_de_plazo,
            },
        }
        return Response(comprobante, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'], url_path='poner-en-revision')
    def poner_en_revision(self, request, pk=None):
        entrega = self.get_object()
        if not _puede_gestionar_entrega(request.user, entrega):
            raise PermissionDenied('Solo el docente de la sección puede revisar esta entrega.')
        try:
            entrega = cambiar_estado_revision(entrega_id=pk, docente=request.user)
        except DjangoValidationError as e:
            return Response({'error': _mensaje_error(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"mensaje": "La entrega ahora está En revisión", "data": self.get_serializer(entrega).data})

    @action(detail=True, methods=['post'], url_path='reabrir-entrega')
    def reabrir(self, request, pk=None):
        entrega = self.get_object()
        if not _puede_gestionar_entrega(request.user, entrega):
            raise PermissionDenied('Solo el docente de la sección puede reabrir esta entrega.')
        try:
            entrega = reabrir_entrega(entrega_id=pk, docente=request.user)
        except DjangoValidationError as e:
            return Response({'error': _mensaje_error(e)}, status=status.HTTP_400_BAD_REQUEST)
        return Response({"mensaje": "La entrega ha sido Reabierta para el estudiante", "data": self.get_serializer(entrega).data})

    @action(detail=False, methods=['get'], url_path='mis-pendientes', pagination_class=None)
    def mis_pendientes(self, request):
        """Tareas de las secciones del estudiante sin envío definitivo y que aún admiten entrega."""
        perfil = getattr(request.user, 'perfil_estudiante', None)
        if perfil is None:
            return Response([], status=status.HTTP_200_OK)

        enviadas = EntregaTarea.objects.filter(
            estudiante=request.user,
            estado__in=[EntregaTarea.EstadoEntrega.ENVIADO, EntregaTarea.EstadoEntrega.EN_REVISION],
        ).values_list('tarea_id', flat=True)

        tareas = (
            Tarea.objects.filter(seccion__inscripciones__estudiante=perfil)
            .filter(Q(fecha_cierre__gte=timezone.now()) | Q(permite_atrasados=True))
            .exclude(id__in=enviadas)
            .select_related('seccion__asignatura')
            .distinct()
            .order_by('fecha_cierre')
        )
        data = [{
            "tarea_id": t.id,
            "titulo": t.titulo,
            "descripcion": t.descripcion,
            "fecha_cierre": t.fecha_cierre,
            "permite_atrasados": t.permite_atrasados,
            "seccion_id": t.seccion_id,
            "curso": (
                f'{t.seccion.asignatura.codigo} · {t.seccion.asignatura.nombre} · Sec. {t.seccion.numero_seccion}'
                if t.seccion_id else None
            ),
        } for t in tareas]
        return Response(data, status=status.HTTP_200_OK)
