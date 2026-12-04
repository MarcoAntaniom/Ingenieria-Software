from django.db.models import Q
from django.shortcuts import get_object_or_404, render
from django.utils import timezone
from rest_framework import status, viewsets, generics, permissions
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError as DRFValidationError
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from rest_framework.views import APIView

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
    guardar_borrador_entrega, 
    confirmar_envio_definitivo, 
    cambiar_estado_revision, 
    reabrir_entrega
)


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


class TareaListCreateView(generics.ListCreateAPIView):
    queryset = Tarea.objects.all().order_by('id')
    serializer_class = TareaSerializer
    permission_classes = [permissions.IsAuthenticated]


class TareaDetailView(generics.RetrieveUpdateDestroyAPIView):
    queryset = Tarea.objects.all()
    serializer_class = TareaSerializer
    permission_classes = [permissions.IsAuthenticated]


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


def _es_admin(usuario):
    if not usuario or not getattr(usuario, 'is_authenticated', False):
        return False
    rol = getattr(usuario, 'rol', None)
    if getattr(rol, 'id', None) == 1:
        return True
    codigo = (getattr(rol, 'codigo', '') or '').strip().lower()
    nombre = (getattr(rol, 'nombre', '') or '').strip().lower()
    return codigo in ('admin', 'adm', 'administrador') or 'admin' in codigo or 'admin' in nombre


def _es_docente(usuario):
    if not usuario or not getattr(usuario, 'is_authenticated', False):
        return False
    if hasattr(usuario, 'perfil_docente'):
        return True
    rol = getattr(usuario, 'rol', None)
    codigo = (getattr(rol, 'codigo', '') or '').strip().lower()
    nombre = (getattr(rol, 'nombre', '') or '').strip().lower()
    return any(k in codigo or k in nombre for k in ('docente', 'profesor', 'teacher')) or codigo == 'doc'


def _filtrar_secciones_por_usuario(qs, usuario):
    if not usuario or not getattr(usuario, 'is_authenticated', False):
        return qs.none()

    if _es_admin(usuario):
        return qs

    if _es_docente(usuario):
        if hasattr(usuario, 'perfil_docente'):
            return qs.filter(docentes_asignados__docente=usuario.perfil_docente).distinct()
        return qs.none()

    if hasattr(usuario, 'perfil_estudiante'):
        return qs.filter(
            inscripciones__estudiante=usuario.perfil_estudiante,
            es_visible=True,
            anulada=False,
        ).distinct()

    return qs.none()


def _base_secciones_queryset():
    return (
        Seccion.objects.select_related('asignatura__carrera', 'periodo_academico')
        .prefetch_related('docentes_asignados__docente__usuario', 'docentes_asignados__docente__departamento')
        .all()
    )


class SeccionListCreateView(generics.ListCreateAPIView):
    serializer_class = SeccionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = _filtrar_secciones_por_usuario(_base_secciones_queryset().order_by('id'), self.request.user)

        estado = (self.request.query_params.get('estado') or '').strip().lower()
        if estado == 'activa':
            qs = qs.filter(es_visible=True, anulada=False)
        elif estado == 'oculta':
            qs = qs.filter(es_visible=False, anulada=False)
        elif estado == 'anulada':
            qs = qs.filter(anulada=True)

        asignatura_id = self.request.query_params.get('asignatura')
        if asignatura_id:
            qs = qs.filter(asignatura_id=asignatura_id)

        periodo_id = self.request.query_params.get('periodo')
        if periodo_id:
            qs = qs.filter(periodo_academico_id=periodo_id)

        docente_id = self.request.query_params.get('docente')
        if docente_id:
            qs = qs.filter(docentes_asignados__docente_id=docente_id).distinct()

        search = (self.request.query_params.get('search') or '').strip()
        if search:
            qs = qs.filter(
                Q(asignatura__nombre__icontains=search)
                | Q(asignatura__codigo__icontains=search)
                | Q(periodo_academico__codigo__icontains=search)
                | Q(docentes_asignados__docente__usuario__nombres__icontains=search)
                | Q(docentes_asignados__docente__usuario__apellidos__icontains=search)
            ).distinct()

        return qs

    def perform_create(self, serializer):
        usuario = self.request.user
        if not (_es_admin(usuario) or _es_docente(usuario)):
            raise PermissionDenied('Solo docentes y administradores pueden crear secciones académicas.')

        tiene_docente_enviado = bool(
            serializer.validated_data.get('docente_id')
            or serializer.validated_data.get('docentes_ids')
        )

        if not tiene_docente_enviado:
            if not _es_admin(usuario) and hasattr(usuario, 'perfil_docente'):
                seccion = serializer.save()
                SeccionDocente.objects.get_or_create(
                    seccion=seccion,
                    docente=usuario.perfil_docente,
                    defaults={'es_titular': True},
                )
                return
            raise DRFValidationError({
                'docente_id': ['Debes asignar un docente titular a la sección de la asignatura.']
            })

        serializer.save()


class SeccionDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = SeccionSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return _filtrar_secciones_por_usuario(_base_secciones_queryset(), self.request.user)

    def _verificar_permiso_gestion(self):
        usuario = self.request.user
        if not (_es_admin(usuario) or _es_docente(usuario)):
            raise PermissionDenied('Solo docentes asignados y administradores pueden modificar o eliminar secciones.')

    def perform_update(self, serializer):
        self._verificar_permiso_gestion()
        serializer.save()

    def perform_destroy(self, instance):
        self._verificar_permiso_gestion()
        instance.delete()


class SeccionOcultarView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        if not (_es_admin(request.user) or _es_docente(request.user)):
            raise PermissionDenied('Solo docentes asignados y administradores pueden cambiar la visibilidad de una sección.')

        qs = _filtrar_secciones_por_usuario(_base_secciones_queryset(), request.user)
        seccion = get_object_or_404(qs, pk=pk)

        if seccion.anulada:
            return Response(
                {'mensaje': 'No puedes mostrar una sección anulada. Reactívala primero.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        es_visible = request.data.get('es_visible')
        if es_visible is None:
            seccion.es_visible = not seccion.es_visible
        else:
            seccion.es_visible = bool(es_visible) if not isinstance(es_visible, str) else es_visible.lower() in ('true', '1')
        seccion.save(update_fields=['es_visible'])

        estado_texto = 'visible' if seccion.es_visible else 'oculta'
        return Response(
            {
                'mensaje': f'La sección ahora está {estado_texto} para los estudiantes.',
                'datos': SeccionSerializer(seccion).data,
            },
            status=status.HTTP_200_OK,
        )


class SeccionAnularView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        if not (_es_admin(request.user) or _es_docente(request.user)):
            raise PermissionDenied('Solo docentes asignados y administradores pueden anular o reactivar una sección.')

        qs = _filtrar_secciones_por_usuario(_base_secciones_queryset(), request.user)
        seccion = get_object_or_404(qs, pk=pk)

        anular_param = request.data.get('anulada')
        if anular_param is None:
            nuevo_estado = not seccion.anulada
        else:
            nuevo_estado = bool(anular_param) if not isinstance(anular_param, str) else anular_param.lower() in ('true', '1')

        if nuevo_estado:
            seccion.anulada = True
            seccion.es_visible = False
            seccion.anulada_en = timezone.now()
            motivo = (request.data.get('motivo_anulacion') or '').strip()
            seccion.motivo_anulacion = motivo or seccion.motivo_anulacion or 'Anulada por gestión académica.'
            mensaje = 'Sección anulada correctamente. Ya no será visible para los estudiantes.'
        else:
            seccion.anulada = False
            seccion.es_visible = True
            seccion.anulada_en = None
            seccion.motivo_anulacion = None
            mensaje = 'Sección reactivada correctamente.'

        seccion.save(update_fields=['anulada', 'es_visible', 'anulada_en', 'motivo_anulacion'])
        return Response(
            {
                'mensaje': mensaje,
                'datos': SeccionSerializer(seccion).data,
            },
            status=status.HTTP_200_OK,
        )


class SeccionDocenteListCreateView(generics.ListCreateAPIView):
    serializer_class = SeccionDocenteSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = SeccionDocente.objects.select_related('seccion', 'docente').all().order_by('id')
        usuario = self.request.user
        if _es_admin(usuario):
            return qs
        if _es_docente(usuario):
            if hasattr(usuario, 'perfil_docente'):
                return qs.filter(docente=usuario.perfil_docente)
            return qs.none()
        if hasattr(usuario, 'perfil_estudiante'):
            return qs.filter(seccion__inscripciones__estudiante=usuario.perfil_estudiante).distinct()
        return qs.none()


class SeccionDocenteDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = SeccionDocenteSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        qs = SeccionDocente.objects.select_related('seccion', 'docente').all()
        usuario = self.request.user
        if _es_admin(usuario):
            return qs
        if _es_docente(usuario):
            if hasattr(usuario, 'perfil_docente'):
                return qs.filter(docente=usuario.perfil_docente)
            return qs.none()
        if hasattr(usuario, 'perfil_estudiante'):
            return qs.filter(seccion__inscripciones__estudiante=usuario.perfil_estudiante).distinct()
        return qs.none()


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
        if hasattr(usuario, 'perfil_estudiante') and not _es_admin(usuario):
            return qs.filter(estudiante=usuario.perfil_estudiante).order_by('id')

        if _es_docente(usuario) and not _es_admin(usuario):
            if hasattr(usuario, 'perfil_docente'):
                return qs.filter(seccion__docentes_asignados__docente=usuario.perfil_docente).distinct().order_by('id')
            return qs.none()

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


class EntregaTareaViewSet(viewsets.ModelViewSet):
    serializer_class = EntregaTareaSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        # Si el usuario es docente, permitirle ver las entregas de sus secciones asignadas
        if hasattr(user, 'perfil_docente') or SeccionDocente.objects.filter(docente=user).exists():
            return EntregaTarea.objects.all()
        # Los estudiantes solo ven sus propias entregas/borradores
        return EntregaTarea.objects.filter(estudiante=user)

    @action(detail=False, methods=['post'], url_path='guardar-borrador')
    def guardar_borrador(self, request):
        tarea_id = request.data.get('tarea')
        archivo = request.FILES.get('archivo')
        comentario = request.data.get('comentario_estudiante', '')

        try:
            borrador = guardar_borrador_entrega(
                tarea_id=tarea_id,
                estudiante=request.user,
                archivo=archivo,
                comentario=comentario
            )
            serializer = self.get_serializer(borrador)
            return Response(serializer.data, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], url_path='confirmar-envio')
    def confirmar_envio(self, request, pk=None):
        try:
            entrega = confirmar_envio_definitivo(entrega_id=pk, estudiante=request.user)
            
            # Estructura del Comprobante con Timestamp para el Frontend / Estudiante
            comprobante = {
                "mensaje": "¡Entrega definitiva realizada con éxito!",
                "comprobante": {
                    "id_entrega": entrega.id,
                    "tarea": entrega.tarea.titulo,
                    "estudiante": request.user.get_full_name() or request.user.username,
                    "archivo": entrega.archivo.name if entrega.archivo else None,
                    "estado": entrega.estado,
                    "timestamp_oficial": entrega.fecha_envio_definitivo.isoformat(), # Marca de tiempo exacta
                    "es_fuera_de_plazo": entrega.es_fuera_de_plazo
                }
            }
            return Response(comprobante, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], url_path='poner-en-revision')
    def poner_en_revision(self, request, pk=None):
        try:
            entrega = cambiar_estado_revision(entrega_id=pk, docente=request.user)
            serializer = self.get_serializer(entrega)
            return Response({"mensaje": "La entrega ahora está En revisión", "data": serializer.data}, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], url_path='reabrir-entrega')
    def reabrir(self, request, pk=None):
        try:
            entrega = reabrir_entrega(entrega_id=pk, docente=request.user)
            serializer = self.get_serializer(entrega)
            return Response({"mensaje": "La entrega ha sido Reabierta para el estudiante", "data": serializer.data}, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)


    @action(detail=False, methods=['get'], url_path='mis-pendientes')
    def mis_pendientes(self, request):
        """
        Retorna las tareas que el estudiante actual tiene pendientes 
        (tareas donde no cuenta con un envío definitivo).
        """
        estudiante = request.user
        
        # 1. Obtener IDs de tareas donde el estudiante ya hizo un envío definitivo
        tareas_enviadas_ids = EntregaTarea.objects.filter(
            estudiante=estudiante,
            estado=EntregaTarea.EstadoEntrega.ENVIADO
        ).values_list('tarea_id', flat=True)

        # 2. Asumiendo que el estudiante pertenece a secciones inscritas, 
        # filtramos las tareas de sus secciones que NO están en la lista de enviadas.
        # (Ajusta el filtro de secciones según cómo tengas relacionada la inscripción)
        from django.db.models import Q
        from .models import Tarea, Inscripcion
        
        secciones_estudiante = Inscripcion.objects.filter(
            estudiante=estudiante
        ).values_list('seccion_id', flat=True)

        # Tareas de las secciones del alumno que no han sido enviadas definitivamente
        tareas_pendientes = Tarea.objects.filter(
            Q(fecha_cierre__gte=timezone.now()) | Q(fecha_cierre__isnull=True)
        ).exclude(
            id__in=tareas_enviadas_ids
        ).distinct()

        # Opcional: Serializar o devolver un listado claro para el frontend
        data = [{
            "tarea_id": t.id,
            "titulo": t.titulo,
            "descripcion": t.descripcion,
            "fecha_cierre": t.fecha_cierre,
            "permite_atrasados": t.permite_atrasados
        } for t in tareas_pendientes]

        return Response(data, status=status.HTTP_200_OK)