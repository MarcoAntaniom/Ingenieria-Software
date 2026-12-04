from collections import defaultdict
from datetime import timedelta
from decimal import Decimal, InvalidOperation
import re
from django.core.exceptions import ValidationError
from django.db.models import Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from config.exception_handler import formatear_errores_serializer
from apps.academico.models import Inscripcion, Seccion
from apps.academico.services import obtener_secciones_usuario_ids
from apps.usuarios.models import PerfilEstudiante, PerfilDocente
from apps.archivos.models import Archivo
from .export_utils import generar_csv_bytes, generar_xlsx_bytes
from .models import (
    IntentoEvaluacion,
    Tarea,
    EntregaTarea,
    EstadoEntrega,
    ArchivoEntrega,
    Rubrica,
    CriteriosRubrica,
    NivelCriterio,
    EvaluacionCriterio,
)
from .serializers import (
    TareaSerializer,
    EntregaTareaEvaluacionSerializer,
    RubricaSerializer,
)

MAX_ESPERA_ENTREGA_TARDIA = timedelta(hours=1)


def es_docente_o_admin(usuario):
    if not usuario or not getattr(usuario, 'is_authenticated', False):
        return False
    rol = getattr(usuario, 'rol', None)
    if getattr(rol, 'id', None) == 1:
        return True
    codigo = (getattr(rol, 'codigo', '') or '').lower()
    nombre = (getattr(rol, 'nombre', '') or '').lower()
    if any(k in codigo or k in nombre for k in ('admin', 'docente', 'profesor', 'teacher')):
        return True
    if hasattr(usuario, 'perfil_docente'):
        return True
    return False


def verificar_bloqueo_plazo_tarea(tarea, ahora=None):
    """
    Evalúa las reglas de plazo de una tarea:
    - Si no tiene `fecha_limite`, nunca está bloqueada por plazo.
    - Si aún no supera `fecha_limite`, está dentro de plazo.
    - Si superó `fecha_limite` y `permitir_entregas_tardias` es False, se bloquea de inmediato.
    - Si `permitir_entregas_tardias` es True, permite un máximo de 1 hora de espera
      (`fecha_limite + 1 hora`) y luego se bloquea definitivamente.
    """
    if not tarea.fecha_limite:
        return False, None

    ahora = ahora or timezone.now()
    if ahora <= tarea.fecha_limite:
        return False, None

    if not tarea.permitir_entregas_tardias:
        return (
            True,
            "El tiempo de subida para esta tarea ya venció y no tiene habilitadas las entregas tardías. No se permite entregar nada.",
        )

    limite_maximo_tardio = tarea.fecha_limite + MAX_ESPERA_ENTREGA_TARDIA
    if ahora > limite_maximo_tardio:
        return (
            True,
            "El plazo máximo de 1 hora de espera para entregas tardías ya venció. La entrega se encuentra bloqueada.",
        )

    return False, None


class RubricaListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        queryset = Rubrica.objects.prefetch_related(
            'rubrica__criterios'
        ).all().order_by('-creado_en')
        serializer = RubricaSerializer(queryset, many=True)
        return Response(
            {
                "mensaje": "Rúbricas obtenidas correctamente",
                "datos": serializer.data,
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        if not es_docente_o_admin(request.user):
            return Response(
                {"mensaje": "Solo docentes y administradores pueden crear rúbricas."},
                status=status.HTTP_403_FORBIDDEN,
            )

        perfil_docente = PerfilDocente.objects.filter(usuario=request.user).first()
        if not perfil_docente:
            perfil_docente = PerfilDocente.objects.first()
        if not perfil_docente:
            return Response(
                {"mensaje": "Se requiere un perfil docente registrado para crear una rúbrica."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        titulo = (request.data.get('titulo') or '').strip()
        if not titulo:
            return Response(
                {"mensaje": "El título de la rúbrica es obligatorio."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        rubrica = Rubrica.objects.create(
            docente_creador=perfil_docente,
            titulo=titulo,
            descripcion=(request.data.get('descripcion') or '').strip() or None,
            es_plantilla_global=bool(request.data.get('es_plantilla_global', True)),
        )

        criterios_data = request.data.get('criterios') or []
        for idx, crit in enumerate(criterios_data, start=1):
            crit_titulo = (crit.get('titulo') or '').strip()
            if not crit_titulo:
                continue
            ponderacion = crit.get('ponderacion_porcentaje', 100)
            criterio_obj = CriteriosRubrica.objects.create(
                rubrica=rubrica,
                titulo=crit_titulo,
                descripcion=(crit.get('descripcion') or '').strip() or None,
                ponderacion_porcentaje=ponderacion,
                orden=crit.get('orden', idx),
            )
            niveles_data = crit.get('niveles') or [
                {"nombre_nivel": "Excelente", "descripcion": "Cumple totalmente el criterio", "puntaje": 7.0},
                {"nombre_nivel": "Suficiente", "descripcion": "Cumple parcialmente el criterio", "puntaje": 4.0},
                {"nombre_nivel": "Insuficiente", "descripcion": "No cumple el criterio", "puntaje": 1.0},
            ]
            for niv in niveles_data:
                NivelCriterio.objects.create(
                    criterio=criterio_obj,
                    nombre_nivel=(niv.get('nombre_nivel') or 'Nivel').strip(),
                    descripcion=(niv.get('descripcion') or 'Nivel de evaluación').strip(),
                    puntaje=niv.get('puntaje', 7.0),
                )

        return Response(
            {
                "mensaje": "Rúbrica creada exitosamente",
                "datos": RubricaSerializer(rubrica).data,
            },
            status=status.HTTP_201_CREATED,
        )


ESTADOS_ENTREGADOS = ('ENVIADA', 'EN_REVISION', 'CALIFICADA')


def _obtener_tarea_autorizada(request, pk):
    tarea = get_object_or_404(
        Tarea.objects.select_related('seccion__asignatura', 'rubrica'),
        pk=pk,
    )
    secciones_ids = obtener_secciones_usuario_ids(request.user)
    if secciones_ids is not None and tarea.seccion_id not in secciones_ids:
        return None
    if not es_docente_o_admin(request.user) and (not tarea.es_visible or tarea.anulada):
        return None
    return tarea


class TareaView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        queryset = Tarea.objects.select_related(
            'seccion__asignatura', 'rubrica'
        ).prefetch_related('rubrica__rubrica__criterios').all().order_by('-creado_en')

        secciones_ids = obtener_secciones_usuario_ids(request.user)
        if secciones_ids is not None:
            queryset = queryset.filter(seccion_id__in=secciones_ids)

        seccion_id = request.query_params.get('seccion')
        if seccion_id:
            queryset = queryset.filter(seccion_id=seccion_id)

        es_gestor = es_docente_o_admin(request.user)
        if not es_gestor:
            queryset = queryset.filter(es_visible=True, anulada=False)
        else:
            visibilidad = (request.query_params.get('visibilidad') or request.query_params.get('estado') or '').strip().lower()
            if visibilidad in ('visibles', 'activas', 'activa'):
                queryset = queryset.filter(es_visible=True, anulada=False)
            elif visibilidad in ('ocultas', 'oculta'):
                queryset = queryset.filter(es_visible=False, anulada=False)
            elif visibilidad in ('anuladas', 'anulada'):
                queryset = queryset.filter(anulada=True)

        search = (request.query_params.get('search') or '').strip()
        if search:
            queryset = queryset.filter(
                Q(titulo__icontains=search) | Q(instrucciones__icontains=search)
            )

        estado_entrega = (request.query_params.get('estado_entrega') or '').strip().lower()
        if estado_entrega in ('entregadas', 'no_entregadas'):
            if not es_gestor and hasattr(request.user, 'perfil_estudiante'):
                entregadas_ids = EntregaTarea.objects.filter(
                    estudiante=request.user.perfil_estudiante,
                    estado__codigo__in=ESTADOS_ENTREGADOS,
                ).values_list('tarea_id', flat=True)
                if estado_entrega == 'entregadas':
                    queryset = queryset.filter(id__in=entregadas_ids)
                else:
                    queryset = queryset.exclude(id__in=entregadas_ids)
            elif es_gestor:
                tareas_con_entregas = EntregaTarea.objects.filter(
                    estado__codigo__in=ESTADOS_ENTREGADOS
                ).values_list('tarea_id', flat=True).distinct()
                if estado_entrega == 'entregadas':
                    queryset = queryset.filter(id__in=tareas_con_entregas)
                else:
                    queryset = queryset.exclude(id__in=tareas_con_entregas)

        serializer = TareaSerializer(queryset, many=True)
        return Response(
            {
                "mensaje": "Tareas obtenidas correctamente",
                "datos": serializer.data,
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        if not es_docente_o_admin(request.user):
            return Response(
                {"mensaje": "Solo docentes y administradores pueden crear tareas."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = TareaSerializer(data=request.data)

        if serializer.is_valid():
            secciones_ids = obtener_secciones_usuario_ids(request.user)
            seccion_obj = serializer.validated_data.get('seccion')
            if secciones_ids is not None and (not seccion_obj or seccion_obj.id not in secciones_ids):
                return Response(
                    {"mensaje": "No tienes permiso para crear tareas en una sección que no te corresponde."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            if seccion_obj and seccion_obj.anulada:
                return Response(
                    {"mensaje": "No puedes crear tareas en una sección anulada."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            tarea = serializer.save()
            return Response(
                {
                    "mensaje": "Tarea creada exitosamente",
                    "tarea": TareaSerializer(tarea).data,
                },
                status=status.HTTP_201_CREATED,
            )

        resumen, errores = formatear_errores_serializer(
            serializer.errors, prefijo="No se pudo crear la tarea"
        )
        return Response(
            {
                "mensaje": resumen,
                "error": errores,
            },
            status=status.HTTP_400_BAD_REQUEST,
        )


class TareaDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, pk):
        tarea = _obtener_tarea_autorizada(request, pk)
        if not tarea:
            return Response(
                {"mensaje": "La tarea solicitada no existe o no tienes acceso a ella."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(
            {
                "mensaje": "Tarea obtenida correctamente",
                "datos": TareaSerializer(tarea).data,
            },
            status=status.HTTP_200_OK,
        )

    def _actualizar(self, request, pk, partial=False):
        if not es_docente_o_admin(request.user):
            return Response(
                {"mensaje": "Solo docentes y administradores pueden editar tareas."},
                status=status.HTTP_403_FORBIDDEN,
            )
        tarea = _obtener_tarea_autorizada(request, pk)
        if not tarea:
            return Response(
                {"mensaje": "La tarea solicitada no existe o no pertenece a tus secciones."},
                status=status.HTTP_404_NOT_FOUND,
            )

        serializer = TareaSerializer(tarea, data=request.data, partial=partial)
        if serializer.is_valid():
            secciones_ids = obtener_secciones_usuario_ids(request.user)
            nueva_seccion = serializer.validated_data.get('seccion', tarea.seccion)
            if secciones_ids is not None and nueva_seccion.id not in secciones_ids:
                return Response(
                    {"mensaje": "No tienes permiso para mover la tarea a una sección que no te corresponde."},
                    status=status.HTTP_403_FORBIDDEN,
                )
            tarea_actualizada = serializer.save()
            return Response(
                {
                    "mensaje": "Tarea actualizada correctamente.",
                    "datos": TareaSerializer(tarea_actualizada).data,
                },
                status=status.HTTP_200_OK,
            )

        resumen, errores = formatear_errores_serializer(
            serializer.errors, prefijo="No se pudo actualizar la tarea"
        )
        return Response(
            {
                "mensaje": resumen,
                "error": errores,
            },
            status=status.HTTP_400_BAD_REQUEST,
        )

    def put(self, request, pk):
        return self._actualizar(request, pk, partial=False)

    def patch(self, request, pk):
        return self._actualizar(request, pk, partial=True)

    def delete(self, request, pk):
        if not es_docente_o_admin(request.user):
            return Response(
                {"mensaje": "Solo docentes y administradores pueden eliminar tareas."},
                status=status.HTTP_403_FORBIDDEN,
            )
        tarea = _obtener_tarea_autorizada(request, pk)
        if not tarea:
            return Response(
                {"mensaje": "La tarea solicitada no existe o no pertenece a tus secciones."},
                status=status.HTTP_404_NOT_FOUND,
            )
        titulo = tarea.titulo
        tarea.delete()
        return Response(
            {"mensaje": f"La tarea '{titulo}' fue eliminada correctamente."},
            status=status.HTTP_200_OK,
        )


class TareaOcultarView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        if not es_docente_o_admin(request.user):
            return Response(
                {"mensaje": "Solo docentes y administradores pueden cambiar la visibilidad de una tarea."},
                status=status.HTTP_403_FORBIDDEN,
            )
        tarea = _obtener_tarea_autorizada(request, pk)
        if not tarea:
            return Response(
                {"mensaje": "La tarea solicitada no existe o no pertenece a tus secciones."},
                status=status.HTTP_404_NOT_FOUND,
            )
        if tarea.anulada:
            return Response(
                {"mensaje": "No puedes mostrar una tarea anulada. Reactívala primero."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        es_visible = request.data.get('es_visible')
        if es_visible is None:
            tarea.es_visible = not tarea.es_visible
        else:
            tarea.es_visible = (
                bool(es_visible)
                if not isinstance(es_visible, str)
                else es_visible.lower() in ('true', '1')
            )
        tarea.save(update_fields=['es_visible'])
        estado_texto = 'visible' if tarea.es_visible else 'oculta'
        return Response(
            {
                "mensaje": f"La tarea '{tarea.titulo}' ahora está {estado_texto} para los estudiantes.",
                "datos": TareaSerializer(tarea).data,
            },
            status=status.HTTP_200_OK,
        )


class TareaAnularView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        if not es_docente_o_admin(request.user):
            return Response(
                {"mensaje": "Solo docentes y administradores pueden anular o reactivar una tarea."},
                status=status.HTTP_403_FORBIDDEN,
            )
        tarea = _obtener_tarea_autorizada(request, pk)
        if not tarea:
            return Response(
                {"mensaje": "La tarea solicitada no existe o no pertenece a tus secciones."},
                status=status.HTTP_404_NOT_FOUND,
            )

        anular_param = request.data.get('anulada')
        if anular_param is None:
            nuevo_estado = not tarea.anulada
        else:
            nuevo_estado = (
                bool(anular_param)
                if not isinstance(anular_param, str)
                else anular_param.lower() in ('true', '1')
            )

        if nuevo_estado:
            tarea.anulada = True
            tarea.es_visible = False
            tarea.anulada_en = timezone.now()
            motivo = (request.data.get('motivo_anulacion') or '').strip()
            tarea.motivo_anulacion = motivo or tarea.motivo_anulacion or 'Anulada por el docente.'
            mensaje = f"La tarea '{tarea.titulo}' fue anulada correctamente."
        else:
            tarea.anulada = False
            tarea.es_visible = True
            tarea.anulada_en = None
            tarea.motivo_anulacion = None
            mensaje = f"La tarea '{tarea.titulo}' fue reactivada correctamente."

        tarea.save(update_fields=['anulada', 'es_visible', 'anulada_en', 'motivo_anulacion'])
        return Response(
            {
                "mensaje": mensaje,
                "datos": TareaSerializer(tarea).data,
            },
            status=status.HTTP_200_OK,
        )


class EntregaEvaluacionListCreateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        queryset = EntregaTarea.objects.select_related(
            'tarea__rubrica', 'estudiante__usuario', 'estado'
        ).prefetch_related(
            'archivos_adjuntos__archivo__tipo_archivo',
            'evaluaciones_criterios__criterio',
            'evaluaciones_criterios__nivel_seleccionado',
        ).all().order_by('-fecha_envio')

        secciones_ids = obtener_secciones_usuario_ids(request.user)
        if secciones_ids is not None:
            queryset = queryset.filter(tarea__seccion_id__in=secciones_ids)

        tarea_id = request.query_params.get('tarea')
        if tarea_id:
            queryset = queryset.filter(tarea_id=tarea_id)

        seccion_id = request.query_params.get('seccion')
        if seccion_id:
            queryset = queryset.filter(tarea__seccion_id=seccion_id)

        estado_param = (request.query_params.get('estado') or '').strip().upper()
        if estado_param:
            if estado_param == 'ENTREGADA':
                queryset = queryset.filter(estado__codigo__in=ESTADOS_ENTREGADOS)
            else:
                queryset = queryset.filter(estado__codigo=estado_param)

        calificada_param = (request.query_params.get('calificada') or '').strip().lower()
        if calificada_param in ('true', '1', 'si'):
            queryset = queryset.filter(nota_final__isnull=False)
        elif calificada_param in ('false', '0', 'no'):
            queryset = queryset.filter(nota_final__isnull=True)

        search = (request.query_params.get('search') or '').strip()
        if search:
            queryset = queryset.filter(
                Q(tarea__titulo__icontains=search)
                | Q(estudiante__usuario__nombres__icontains=search)
                | Q(estudiante__usuario__apellidos__icontains=search)
                | Q(estudiante__usuario__rut__icontains=search)
                | Q(estudiante__usuario__correo_institucional__icontains=search)
            )

        # Cumplimiento Ley 19.628 (RNF-05 / HU-14): aislamiento estricto entre estudiantes
        if not es_docente_o_admin(request.user):
            if hasattr(request.user, 'perfil_estudiante'):
                queryset = queryset.filter(estudiante=request.user.perfil_estudiante)
            else:
                queryset = queryset.none()

        tardia_param = (request.query_params.get('tardia') or '').strip().lower()
        items = list(queryset)
        if tardia_param in ('true', '1', 'si'):
            items = [
                e for e in items
                if e.tarea_id and e.tarea.fecha_limite and e.fecha_envio and e.fecha_envio > e.tarea.fecha_limite
            ]
        elif tardia_param in ('false', '0', 'no'):
            items = [
                e for e in items
                if not (e.tarea_id and e.tarea.fecha_limite and e.fecha_envio and e.fecha_envio > e.tarea.fecha_limite)
            ]

        serializer = EntregaTareaEvaluacionSerializer(
            items, many=True, context={'request': request}
        )
        return Response(
            {
                "mensaje": "Entregas obtenidas correctamente",
                "datos": serializer.data,
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        """
        Permite guardar una entrega en estado BORRADOR (`es_borrador: true`) o
        enviarla definitivamente (`es_borrador: false`).
        - Si la entrega ya fue enviada (`ENVIADA` / `EN_REVISION` / `CALIFICADA`), bloquea cambios
          salvo que el docente la haya puesto en estado `REABIERTA`.
        - Si ya pasó la `fecha_limite` de la tarea:
          * Si `permitir_entregas_tardias` es `False`, bloquea de inmediato.
          * Si `permitir_entregas_tardias` es `True`, permite máximo 1 hora de espera y luego bloquea.
        """
        tarea_id = request.data.get('tarea')
        estudiante_id = request.data.get('estudiante')
        observaciones = request.data.get('observaciones_generales', '')
        archivos_ids = request.data.get('archivos_ids', [])
        es_borrador = request.data.get('es_borrador', True)
        if isinstance(es_borrador, str):
            es_borrador = es_borrador.lower() in {'true', '1', 'borrador'}

        tarea = get_object_or_404(Tarea, pk=tarea_id)

        if tarea.anulada:
            return Response(
                {
                    "mensaje": "Esta tarea fue anulada por el docente y no admite nuevas entregas.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not es_docente_o_admin(request.user) and not tarea.es_visible:
            return Response(
                {
                    "mensaje": "Esta tarea se encuentra oculta actualmente y no admite entregas.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        perfil_estudiante = None
        if estudiante_id and es_docente_o_admin(request.user):
            perfil_estudiante = PerfilEstudiante.objects.filter(pk=estudiante_id).first()
        if not perfil_estudiante and hasattr(request.user, 'perfil_estudiante'):
            perfil_estudiante = request.user.perfil_estudiante

        if not perfil_estudiante:
            return Response(
                {
                    "mensaje": "Tu cuenta necesita un Perfil de Estudiante vinculado para guardar o enviar una entrega.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        entrega_existente = EntregaTarea.objects.select_related('estado').filter(
            tarea=tarea,
            estudiante=perfil_estudiante,
        ).first()

        es_reabierta = (
            entrega_existente is not None
            and entrega_existente.estado.codigo == 'REABIERTA'
        )

        if (
            entrega_existente
            and entrega_existente.estado.codigo not in ('BORRADOR', 'REABIERTA')
        ):
            return Response(
                {
                    "mensaje": "Esta entrega ya fue enviada de forma definitiva y no se puede modificar a menos que el docente la reabra.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        ahora = timezone.now()
        if not es_reabierta:
            bloqueada, motivo_bloqueo = verificar_bloqueo_plazo_tarea(tarea, ahora)
            if bloqueada:
                return Response(
                    {"mensaje": motivo_bloqueo},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        codigo_objetivo = 'BORRADOR' if es_borrador else 'ENVIADA'
        estado_obj, _ = EstadoEntrega.objects.get_or_create(codigo=codigo_objetivo)

        if entrega_existente:
            entrega = entrega_existente
            if observaciones is not None:
                entrega.observaciones_generales = observaciones
            entrega.estado = estado_obj
            entrega.fecha_envio = ahora
            entrega.save()
        else:
            entrega = EntregaTarea.objects.create(
                tarea=tarea,
                estudiante=perfil_estudiante,
                observaciones_generales=observaciones,
                estado=estado_obj,
            )

        if isinstance(archivos_ids, list) and archivos_ids:
            archivos = Archivo.objects.filter(id__in=archivos_ids)
            for archivo in archivos:
                ArchivoEntrega.objects.get_or_create(
                    entrega=entrega,
                    archivo=archivo,
                )

        # Si es envío definitivo, exige que exista al menos un archivo o comentario
        total_adjuntos = entrega.archivos_adjuntos.count()
        if not es_borrador and total_adjuntos == 0 and not (entrega.observaciones_generales or '').strip():
            estado_borrador, _ = EstadoEntrega.objects.get_or_create(codigo='BORRADOR')
            entrega.estado = estado_borrador
            entrega.save(update_fields=['estado'])
            return Response(
                {
                    "mensaje": "Debes adjuntar al menos un archivo antes de confirmar el envío definitivo.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        mensaje_exito = (
            "Borrador guardado correctamente. Puedes seguir editándolo antes del envío definitivo."
            if es_borrador
            else "¡Entrega definitiva enviada con éxito! Se ha emitido tu comprobante digital con marca de tiempo."
        )

        return Response(
            {
                "mensaje": mensaje_exito,
                "datos": EntregaTareaEvaluacionSerializer(entrega, context={'request': request}).data,
            },
            status=status.HTTP_200_OK if entrega_existente else status.HTTP_201_CREATED,
        )


class ConfirmarEntregaDefinitivaView(APIView):
    """
    Confirma el envío definitivo de una entrega que estaba en estado BORRADOR o REABIERTA,
    bloqueándola contra cualquier modificación futura y emitiendo su comprobante.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        entrega = get_object_or_404(
            EntregaTarea.objects.select_related('tarea', 'estado'),
            pk=pk,
        )

        if hasattr(request.user, 'perfil_estudiante'):
            if entrega.estudiante_id != request.user.perfil_estudiante.id:
                return Response(
                    {"mensaje": "No puedes confirmar la entrega de otro estudiante."},
                    status=status.HTTP_403_FORBIDDEN,
                )

        if entrega.tarea.anulada:
            return Response(
                {"mensaje": "Esta tarea fue anulada por el docente y no permite confirmar entregas."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if entrega.estado.codigo not in ('BORRADOR', 'REABIERTA'):
            return Response(
                {"mensaje": "Esta entrega ya fue enviada de forma definitiva y no admite cambios."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        ahora = timezone.now()
        if entrega.estado.codigo != 'REABIERTA':
            bloqueada, motivo_bloqueo = verificar_bloqueo_plazo_tarea(entrega.tarea, ahora)
            if bloqueada:
                return Response(
                    {"mensaje": motivo_bloqueo},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        if entrega.archivos_adjuntos.count() == 0 and not (entrega.observaciones_generales or '').strip():
            return Response(
                {"mensaje": "No puedes enviar definitivamente un borrador sin archivos ni contenido."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        estado_enviada, _ = EstadoEntrega.objects.get_or_create(codigo='ENVIADA')
        entrega.estado = estado_enviada
        entrega.fecha_envio = ahora
        entrega.save(update_fields=['estado', 'fecha_envio'])

        return Response(
            {
                "mensaje": "¡Entrega definitiva confirmada! Se ha emitido tu comprobante digital y la entrega ha quedado cerrada.",
                "datos": EntregaTareaEvaluacionSerializer(entrega, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class MarcarEnRevisionEntregaView(APIView):
    """
    Cambia el estado de la entrega a 'EN_REVISION' cuando el docente abre/evalúa el trabajo (RF-23).
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        if not es_docente_o_admin(request.user):
            return Response(
                {"mensaje": "Solo docentes y administradores pueden poner una entrega en revisión."},
                status=status.HTTP_403_FORBIDDEN,
            )

        entrega = get_object_or_404(
            EntregaTarea.objects.select_related('tarea', 'estado'),
            pk=pk,
        )

        if entrega.estado.codigo == 'ENVIADA':
            estado_revision, _ = EstadoEntrega.objects.get_or_create(codigo='EN_REVISION')
            entrega.estado = estado_revision
            entrega.save(update_fields=['estado'])

        return Response(
            {
                "mensaje": "La entrega se encuentra ahora En Revisión.",
                "datos": EntregaTareaEvaluacionSerializer(entrega, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class ReabrirEntregaView(APIView):
    """
    Permite al docente reabrir el plazo de entrega para un estudiante específico,
    habilitando un nuevo intento (RF-30 / HU-08).
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        if not es_docente_o_admin(request.user):
            return Response(
                {"mensaje": "Solo docentes y administradores pueden reabrir una entrega."},
                status=status.HTTP_403_FORBIDDEN,
            )

        entrega = get_object_or_404(
            EntregaTarea.objects.select_related('tarea', 'estado'),
            pk=pk,
        )

        estado_reabierta, _ = EstadoEntrega.objects.get_or_create(codigo='REABIERTA')
        entrega.estado = estado_reabierta
        entrega.save(update_fields=['estado'])

        return Response(
            {
                "mensaje": "Entrega reabierta exitosamente para que el estudiante pueda realizar un nuevo envío.",
                "datos": EntregaTareaEvaluacionSerializer(entrega, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


class CalificarEntregaView(APIView):
    """
    Registra la calificación en escala chilena (1.0 a 7.0 con un decimal),
    calcula el estado conceptual (Aprobado >= 4.0 / Reprobado < 4.0),
    aplica el descuento automático del 1% por atraso (salvo exención docente),
    permite evaluar con rúbrica y adjuntar archivos corregidos de retroalimentación.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        if not es_docente_o_admin(request.user):
            return Response(
                {"mensaje": "Solo docentes y administradores pueden calificar entregas."},
                status=status.HTTP_403_FORBIDDEN,
            )

        entrega = get_object_or_404(
            EntregaTarea.objects.select_related('tarea', 'estado'),
            pk=pk,
        )
        nota_final_raw = request.data.get('nota_final')
        observaciones = request.data.get('observaciones_generales')
        eximir_penalizacion = request.data.get('eximir_penalizacion', False)
        if isinstance(eximir_penalizacion, str):
            eximir_penalizacion = eximir_penalizacion.lower() in {'true', '1'}
        archivos_retro_ids = request.data.get('archivos_retroalimentacion_ids', [])
        criterios_evaluados = request.data.get('evaluaciones_criterios', [])

        if nota_final_raw is None:
            return Response(
                {"mensaje": "Se requiere 'nota_final' para calificar la entrega."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            nota_base = Decimal(str(nota_final_raw)).quantize(Decimal('0.1'))
        except (InvalidOperation, TypeError, ValueError):
            return Response(
                {"mensaje": "La nota ingresada no tiene un formato numérico válido."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if nota_base < Decimal('1.0') or nota_base > Decimal('7.0'):
            return Response(
                {
                    "mensaje": "La calificación debe estar en la escala oficial chilena entre 1.0 y 7.0.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        es_tardia = bool(
            entrega.tarea_id
            and entrega.tarea.fecha_limite
            and entrega.fecha_envio
            and entrega.fecha_envio > entrega.tarea.fecha_limite
        )

        # Descuento automático del 1% por hora de atraso (1h máx.) salvo exención docente (RF-21 / RF-22)
        if es_tardia and not eximir_penalizacion:
            nota_calculada = max(
                Decimal('1.0'),
                (nota_base * Decimal('0.99')).quantize(Decimal('0.1')),
            )
        else:
            nota_calculada = nota_base

        estado_calificada, _ = EstadoEntrega.objects.get_or_create(codigo='CALIFICADA')
        perfil_docente = PerfilDocente.objects.filter(usuario=request.user).first()

        entrega.nota_final = nota_calculada
        if observaciones is not None:
            entrega.observaciones_generales = observaciones
        entrega.calificado_por = perfil_docente
        entrega.calificado_en = timezone.now()
        entrega.estado = estado_calificada
        entrega.save()

        # Adjuntar archivo(s) corregido(s) de retroalimentación docente (RF-29)
        if isinstance(archivos_retro_ids, list) and archivos_retro_ids:
            archivos = Archivo.objects.filter(id__in=archivos_retro_ids)
            for arch in archivos:
                ArchivoEntrega.objects.get_or_create(
                    entrega=entrega,
                    archivo=arch,
                )

        # Guardar detalle de evaluación por rúbrica si fue enviado (RF-27 / RF-28)
        if isinstance(criterios_evaluados, list) and criterios_evaluados:
            EvaluacionCriterio.objects.filter(entrega=entrega).delete()
            for item in criterios_evaluados:
                criterio_id = item.get('criterio_id')
                nivel_id = item.get('nivel_id')
                if not criterio_id or not nivel_id:
                    continue
                nivel_obj = NivelCriterio.objects.filter(
                    pk=nivel_id, criterio_id=criterio_id
                ).first()
                if nivel_obj:
                    EvaluacionCriterio.objects.create(
                        entrega=entrega,
                        criterio_id=criterio_id,
                        nivel_seleccionado=nivel_obj,
                        puntaje_asignado=nivel_obj.puntaje,
                        retroalimentacion=item.get('retroalimentacion') or None,
                    )

        return Response(
            {
                "mensaje": "Calificación registrada y notificada al estudiante",
                "datos": EntregaTareaEvaluacionSerializer(entrega, context={'request': request}).data,
            },
            status=status.HTTP_200_OK,
        )


def _construir_filas_seguimiento(request, seccion_id=None, tarea_id=None, incluir_ocultas=False):
    """
    Construye el cruce entre tareas y estudiantes inscritos (o el propio estudiante)
    para consultar tareas entregadas, borradores, calificadas y NO entregadas.
    """
    usuario = request.user
    es_gestor = es_docente_o_admin(usuario)
    secciones_ids = obtener_secciones_usuario_ids(usuario)

    secciones_qs = Seccion.objects.select_related('asignatura', 'periodo_academico')
    if secciones_ids is not None:
        secciones_qs = secciones_qs.filter(id__in=secciones_ids)
    if seccion_id:
        secciones_qs = secciones_qs.filter(id=seccion_id)
    if not es_gestor:
        secciones_qs = secciones_qs.filter(es_visible=True, anulada=False)

    secciones = list(secciones_qs.order_by('asignatura__codigo', 'numero_seccion'))
    secciones_permitidas_ids = [s.id for s in secciones]

    if not secciones_permitidas_ids:
        return [], secciones

    tareas_qs = Tarea.objects.select_related(
        'seccion__asignatura', 'seccion__periodo_academico'
    ).filter(seccion_id__in=secciones_permitidas_ids, anulada=False)
    if not es_gestor or not incluir_ocultas:
        tareas_qs = tareas_qs.filter(es_visible=True)
    if tarea_id:
        tareas_qs = tareas_qs.filter(id=tarea_id)
    tareas = list(tareas_qs.order_by('seccion_id', 'fecha_apertura', 'id'))

    if not tareas:
        return [], secciones

    tareas_ids = [t.id for t in tareas]
    entregas_qs = EntregaTarea.objects.select_related(
        'tarea', 'estudiante__usuario', 'estado'
    ).filter(tarea_id__in=tareas_ids)

    if not es_gestor:
        if not hasattr(usuario, 'perfil_estudiante'):
            return [], secciones
        perfil_est = usuario.perfil_estudiante
        entregas_qs = entregas_qs.filter(estudiante=perfil_est)
        estudiantes_por_seccion = {sec_id: [perfil_est] for sec_id in secciones_permitidas_ids}
    else:
        inscripciones = Inscripcion.objects.select_related(
            'estudiante__usuario'
        ).filter(seccion_id__in=secciones_permitidas_ids).order_by(
            'estudiante__usuario__apellidos', 'estudiante__usuario__nombres'
        )
        estudiantes_por_seccion = defaultdict(list)
        vistos = set()
        for insc in inscripciones:
            key = (insc.seccion_id, insc.estudiante_id)
            if key not in vistos:
                vistos.add(key)
                estudiantes_por_seccion[insc.seccion_id].append(insc.estudiante)

    entregas_map = {}
    for entrega in entregas_qs:
        entregas_map[(entrega.tarea_id, entrega.estudiante_id)] = entrega
        # Si existiera una entrega de un estudiante ya no inscrito, incluirlo para vista docente
        if es_gestor:
            sec_id = entrega.tarea.seccion_id
            if all(est.id != entrega.estudiante_id for est in estudiantes_por_seccion[sec_id]):
                estudiantes_por_seccion[sec_id].append(entrega.estudiante)

    filas = []
    ahora = timezone.now()
    for tarea in tareas:
        seccion = tarea.seccion
        asig = seccion.asignatura
        periodo = seccion.periodo_academico
        estudiantes_seccion = estudiantes_por_seccion.get(seccion.id, [])

        for est in estudiantes_seccion:
            est_user = est.usuario
            entrega = entregas_map.get((tarea.id, est.id))
            estado_codigo = entrega.estado.codigo if (entrega and entrega.estado_id) else 'NO_ENTREGADA'
            entregada = estado_codigo in ESTADOS_ENTREGADOS
            es_tardia = bool(
                entrega
                and tarea.fecha_limite
                and entrega.fecha_envio
                and entrega.fecha_envio > tarea.fecha_limite
            )
            nota_final = float(entrega.nota_final) if (entrega and entrega.nota_final is not None) else None
            estado_conceptual = None
            if nota_final is not None:
                estado_conceptual = 'APROBADO' if nota_final >= 4.0 else 'REPROBADO'

            plazo_vencido = bool(tarea.fecha_limite and ahora > tarea.fecha_limite)

            filas.append({
                'seccion_id': seccion.id,
                'periodo_codigo': periodo.codigo if periodo else '',
                'asignatura_codigo': asig.codigo if asig else '',
                'asignatura_nombre': asig.nombre if asig else '',
                'numero_seccion': seccion.numero_seccion,
                'seccion_label': f'{asig.codigo} · {asig.nombre} (Sec. {seccion.numero_seccion})',
                'tarea_id': tarea.id,
                'tarea_titulo': tarea.titulo,
                'tarea_fecha_limite': tarea.fecha_limite.isoformat() if tarea.fecha_limite else None,
                'tarea_puntaje_maximo': float(tarea.puntaje_maximo),
                'tarea_es_visible': tarea.es_visible,
                'plazo_vencido': plazo_vencido,
                'estudiante_id': est.id,
                'estudiante_rut': est_user.rut if est_user else '',
                'estudiante_nombre': f'{est_user.nombres} {est_user.apellidos}'.strip() if est_user else '',
                'estudiante_correo': est_user.correo_institucional if est_user else '',
                'entrega_id': entrega.id if entrega else None,
                'entregada': entregada,
                'estado_entrega': estado_codigo,
                'fecha_envio': entrega.fecha_envio.isoformat() if (entrega and entrega.fecha_envio) else None,
                'es_tardia': es_tardia,
                'nota_final': nota_final,
                'estado_conceptual': estado_conceptual,
                'observaciones_generales': (entrega.observaciones_generales or '') if entrega else '',
            })

    return filas, secciones


class SeguimientoEntregasView(APIView):
    """
    Consulta con filtros para tareas entregadas y no entregadas.
    - Estudiante: ve únicamente sus tareas entregadas y no entregadas.
    - Docente / Admin: ve el estado de entrega de todos los alumnos inscritos por tarea/sección.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        seccion_id = request.query_params.get('seccion')
        tarea_id = request.query_params.get('tarea')
        estado_filtro = (request.query_params.get('estado_entrega') or 'todas').strip().lower()
        search = (request.query_params.get('search') or '').strip().lower()

        filas, _ = _construir_filas_seguimiento(
            request,
            seccion_id=seccion_id,
            tarea_id=tarea_id,
            incluir_ocultas=False,
        )

        resumen = {
            'total': len(filas),
            'entregadas': sum(1 for f in filas if f['entregada']),
            'no_entregadas': sum(1 for f in filas if not f['entregada']),
            'borradores': sum(1 for f in filas if f['estado_entrega'] == 'BORRADOR'),
            'sin_entrega': sum(1 for f in filas if f['estado_entrega'] == 'NO_ENTREGADA'),
            'calificadas': sum(1 for f in filas if f['nota_final'] is not None),
            'tardias': sum(1 for f in filas if f['es_tardia']),
        }

        filtradas = filas
        if estado_filtro == 'entregadas':
            filtradas = [f for f in filtradas if f['entregada']]
        elif estado_filtro == 'no_entregadas':
            filtradas = [f for f in filtradas if not f['entregada']]
        elif estado_filtro == 'borrador':
            filtradas = [f for f in filtradas if f['estado_entrega'] == 'BORRADOR']
        elif estado_filtro == 'sin_entrega':
            filtradas = [f for f in filtradas if f['estado_entrega'] == 'NO_ENTREGADA']
        elif estado_filtro == 'calificadas':
            filtradas = [f for f in filtradas if f['nota_final'] is not None]
        elif estado_filtro == 'pendientes_calificar':
            filtradas = [f for f in filtradas if f['entregada'] and f['nota_final'] is None]
        elif estado_filtro == 'tardias':
            filtradas = [f for f in filtradas if f['es_tardia']]

        if search:
            filtradas = [
                f for f in filtradas
                if search in f['tarea_titulo'].lower()
                or search in f['estudiante_nombre'].lower()
                or search in f['estudiante_rut'].lower()
                or search in f['estudiante_correo'].lower()
                or search in f['seccion_label'].lower()
            ]

        return Response(
            {
                'mensaje': 'Seguimiento de entregas obtenido correctamente.',
                'resumen': resumen,
                'total_filtrado': len(filtradas),
                'datos': filtradas,
            },
            status=status.HTTP_200_OK,
        )


def _slug_archivo(texto):
    limpio = re.sub(r'[^a-zA-Z0-9_-]+', '_', (texto or '').strip())
    return limpio.strip('_').lower() or 'reporte'


class ExportarNotasView(APIView):
    """
    Exporta notas en formato CSV o Excel (.xlsx).
    - Estudiante: sus propias notas de una sección específica (`?seccion=<id>`) o de todas sus secciones.
    - Docente / Admin: notas de todos los alumnos de una sección específica o de todas sus secciones asignadas.
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        formato = (request.query_params.get('formato') or 'csv').strip().lower()
        if formato == 'excel':
            formato = 'xlsx'
        if formato not in ('csv', 'xlsx'):
            return Response(
                {'mensaje': "Formato de exportación no soportado. Usa 'csv' o 'xlsx'."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        seccion_param = request.query_params.get('seccion')
        secciones_ids = obtener_secciones_usuario_ids(request.user)
        if seccion_param:
            try:
                seccion_id = int(seccion_param)
            except (TypeError, ValueError):
                return Response(
                    {'mensaje': 'El identificador de sección debe ser un número entero válido.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if secciones_ids is not None and seccion_id not in secciones_ids:
                return Response(
                    {'mensaje': 'No tienes permisos para exportar las notas de la sección solicitada.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
        else:
            seccion_id = None

        filas, secciones = _construir_filas_seguimiento(
            request,
            seccion_id=seccion_id,
            incluir_ocultas=False,
        )

        es_gestor = es_docente_o_admin(request.user)

        detalle_headers = [
            'Período',
            'Código Asignatura',
            'Asignatura',
            'Sección',
            'RUT Estudiante',
            'Estudiante',
            'Correo',
            'Tarea',
            'Fecha Límite',
            'Estado Entrega',
            'Fecha Envío',
            'Entrega Tardía',
            'Nota Final',
            'Estado Conceptual',
            'Observaciones',
        ]

        estado_legible = {
            'NO_ENTREGADA': 'No entregada',
            'BORRADOR': 'Borrador (sin enviar)',
            'REABIERTA': 'Reabierta',
            'ENVIADA': 'Entregada',
            'EN_REVISION': 'En revisión',
            'CALIFICADA': 'Calificada',
        }

        detalle_rows = []
        agrupado_promedios = defaultdict(lambda: {
            'periodo': '',
            'codigo': '',
            'asignatura': '',
            'seccion': '',
            'rut': '',
            'estudiante': '',
            'correo': '',
            'total_tareas': 0,
            'entregadas': 0,
            'no_entregadas': 0,
            'notas': [],
        })

        for f in filas:
            detalle_rows.append([
                f['periodo_codigo'],
                f['asignatura_codigo'],
                f['asignatura_nombre'],
                f['numero_seccion'],
                f['estudiante_rut'],
                f['estudiante_nombre'],
                f['estudiante_correo'],
                f['tarea_titulo'],
                f['tarea_fecha_limite'][:16].replace('T', ' ') if f['tarea_fecha_limite'] else 'Sin fecha límite',
                estado_legible.get(f['estado_entrega'], f['estado_entrega']),
                f['fecha_envio'][:16].replace('T', ' ') if f['fecha_envio'] else '—',
                'Sí' if f['es_tardia'] else 'No',
                f['nota_final'] if f['nota_final'] is not None else 'Sin calificar',
                f['estado_conceptual'] or 'Pendiente',
                f['observaciones_generales'] or '',
            ])

            clave = (f['seccion_id'], f['estudiante_id'])
            grupo = agrupado_promedios[clave]
            grupo['periodo'] = f['periodo_codigo']
            grupo['codigo'] = f['asignatura_codigo']
            grupo['asignatura'] = f['asignatura_nombre']
            grupo['seccion'] = f['numero_seccion']
            grupo['rut'] = f['estudiante_rut']
            grupo['estudiante'] = f['estudiante_nombre']
            grupo['correo'] = f['estudiante_correo']
            grupo['total_tareas'] += 1
            if f['entregada']:
                grupo['entregadas'] += 1
            else:
                grupo['no_entregadas'] += 1
            if f['nota_final'] is not None:
                grupo['notas'].append(f['nota_final'])

        resumen_headers = [
            'Período',
            'Código Asignatura',
            'Asignatura',
            'Sección',
            'RUT Estudiante',
            'Estudiante',
            'Correo',
            'Total Tareas',
            'Entregadas',
            'No Entregadas',
            'Calificadas',
            'Promedio',
            'Situación',
        ]
        resumen_rows = []
        for grupo in agrupado_promedios.values():
            notas = grupo['notas']
            promedio = round(sum(notas) / len(notas), 1) if notas else None
            situacion = (
                ('APROBADO' if promedio >= 4.0 else 'REPROBADO')
                if promedio is not None
                else 'Sin calificaciones'
            )
            resumen_rows.append([
                grupo['periodo'],
                grupo['codigo'],
                grupo['asignatura'],
                grupo['seccion'],
                grupo['rut'],
                grupo['estudiante'],
                grupo['correo'],
                grupo['total_tareas'],
                grupo['entregadas'],
                grupo['no_entregadas'],
                len(notas),
                promedio if promedio is not None else '—',
                situacion,
            ])

        sufijo_rol = 'docente_alumnos' if es_gestor else 'estudiante'
        if seccion_id and secciones:
            sec = secciones[0]
            base_name = f"notas_{_slug_archivo(sec.asignatura.codigo)}_sec{sec.numero_seccion}_{sufijo_rol}"
        else:
            base_name = f"notas_todas_las_secciones_{sufijo_rol}"

        if formato == 'xlsx':
            contenido = generar_xlsx_bytes([
                ('Detalle de Notas', detalle_headers, detalle_rows),
                ('Resumen Promedios', resumen_headers, resumen_rows),
            ])
            response = HttpResponse(
                contenido,
                content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            )
            response['Content-Disposition'] = f'attachment; filename="{base_name}.xlsx"'
            return response

        contenido = generar_csv_bytes(detalle_headers, detalle_rows)
        response = HttpResponse(contenido, content_type='text/csv; charset=utf-8')
        response['Content-Disposition'] = f'attachment; filename="{base_name}.csv"'
        return response


def iniciar_o_enviar_evaluacion(evaluacion, estudiante):
    ahora = timezone.now()

    if ahora < evaluacion.fecha_inicio or ahora > evaluacion.fecha_cierre:
        raise ValidationError("La evaluación no está disponible en este momento (fuera de plazo).")

    intentos_realizados = IntentoEvaluacion.objects.filter(
        evaluacion=evaluacion, estudiante=estudiante
    ).count()

    if intentos_realizados >= evaluacion.intentos_permitidos:
        raise ValidationError(
            f"Has agotado el límite de {evaluacion.intentos_permitidos} intentos permitidos para esta evaluación."
        )

    nuevo_intento = IntentoEvaluacion.objects.create(
        evaluacion=evaluacion,
        estudiante=estudiante,
        numero_intento=intentos_realizados + 1,
        completado=False,
    )
    return nuevo_intento
