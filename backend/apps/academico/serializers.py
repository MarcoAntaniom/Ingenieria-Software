from django.utils import timezone
from rest_framework import serializers

from apps.usuarios.models import PerfilDocente, PerfilEstudiante
from .models import (
    Asignatura,
    AnuncioAcademico,
    Carrera,
    Departamento,
    EstadoInscripcion,
    Inscripcion,
    PeriodoAcademico,
    Seccion,
    SeccionDocente,
    Tarea,
    EntregaTarea,
    EntregaAcademica,
)
from .validators import validar_tamanio_archivo, validador_extensiones


class CarreraSerializer(serializers.ModelSerializer):
    class Meta:
        model = Carrera
        fields = ['id', 'codigo', 'nombre_carrera']


class DepartamentoSerializer(serializers.ModelSerializer):
    class Meta:
        model = Departamento
        fields = ['id', 'codigo', 'nombre']


class PeriodoAcademicoSerializer(serializers.ModelSerializer):
    class Meta:
        model = PeriodoAcademico
        fields = ['id', 'codigo', 'fecha_inicio', 'fecha_fin', 'activo']


class EstadoInscripcionSerializer(serializers.ModelSerializer):
    class Meta:
        model = EstadoInscripcion
        fields = ['id', 'codigo']


class AsignaturaSerializer(serializers.ModelSerializer):
    carrera = CarreraSerializer(read_only=True)
    carrera_id = serializers.PrimaryKeyRelatedField(
        queryset=Carrera.objects.all(),
        source='carrera',
        write_only=True,
    )

    class Meta:
        model = Asignatura
        fields = ['id', 'carrera', 'carrera_id', 'codigo', 'nombre']


def _serializar_docente_asignado(relacion):
    docente = relacion.docente
    usuario = getattr(docente, 'usuario', None)
    departamento = getattr(docente, 'departamento', None)
    nombre_completo = (
        f"{usuario.nombres} {usuario.apellidos}".strip()
        if usuario
        else str(docente)
    )
    return {
        'seccion_docente_id': relacion.id,
        'docente_id': docente.id,
        'usuario_id': getattr(usuario, 'id', None),
        'nombre_completo': nombre_completo,
        'correo_institucional': getattr(usuario, 'correo_institucional', ''),
        'departamento': getattr(departamento, 'nombre', ''),
        'especialidad': docente.especialidad or '',
        'es_titular': relacion.es_titular,
    }


class SeccionSerializer(serializers.ModelSerializer):
    asignatura = AsignaturaSerializer(read_only=True)
    periodo_academico = PeriodoAcademicoSerializer(read_only=True)
    asignatura_id = serializers.PrimaryKeyRelatedField(
        queryset=Asignatura.objects.all(),
        source='asignatura',
        write_only=True,
    )
    periodo_academico_id = serializers.PrimaryKeyRelatedField(
        queryset=PeriodoAcademico.objects.all(),
        source='periodo_academico',
        write_only=True,
    )
    docente_id = serializers.PrimaryKeyRelatedField(
        queryset=PerfilDocente.objects.select_related('usuario', 'departamento').all(),
        write_only=True,
        required=False,
        allow_null=True,
    )
    docentes_ids = serializers.PrimaryKeyRelatedField(
        queryset=PerfilDocente.objects.select_related('usuario', 'departamento').all(),
        many=True,
        write_only=True,
        required=False,
    )
    docentes = serializers.SerializerMethodField()
    docente_titular = serializers.SerializerMethodField()
    estado_seccion = serializers.SerializerMethodField()

    class Meta:
        model = Seccion
        fields = [
            'id',
            'asignatura',
            'asignatura_id',
            'periodo_academico',
            'periodo_academico_id',
            'numero_seccion',
            'es_visible',
            'anulada',
            'motivo_anulacion',
            'anulada_en',
            'estado_seccion',
            'docentes',
            'docente_titular',
            'docente_id',
            'docentes_ids',
        ]
        read_only_fields = ['anulada_en', 'estado_seccion', 'docentes', 'docente_titular']

    def get_docentes(self, obj):
        relaciones = obj.docentes_asignados.select_related(
            'docente__usuario', 'docente__departamento'
        ).all()
        return [_serializar_docente_asignado(rel) for rel in relaciones]

    def get_docente_titular(self, obj):
        relaciones = list(
            obj.docentes_asignados.select_related(
                'docente__usuario', 'docente__departamento'
            ).all()
        )
        if not relaciones:
            return None
        titular = next((r for r in relaciones if r.es_titular), relaciones[0])
        return _serializar_docente_asignado(titular)

    def get_estado_seccion(self, obj):
        if obj.anulada:
            return 'ANULADA'
        if not obj.es_visible:
            return 'OCULTA'
        return 'ACTIVA'

    def validate_numero_seccion(self, value):
        if value is not None and value < 1:
            raise serializers.ValidationError('El número de sección debe ser mayor o igual a 1.')
        return value

    def _sincronizar_docentes(self, seccion, docente=None, docentes=None):
        if docente is None and docentes is None:
            return

        lista_docentes = []
        if docente is not None:
            lista_docentes.append((docente, True))
        if docentes:
            for idx, doc in enumerate(docentes):
                if all(existing.id != doc.id for existing, _ in lista_docentes):
                    lista_docentes.append((doc, len(lista_docentes) == 0 and idx == 0))

        if not lista_docentes:
            return

        ids_nuevos = {doc.id for doc, _ in lista_docentes}
        SeccionDocente.objects.filter(seccion=seccion).exclude(docente_id__in=ids_nuevos).delete()
        for doc, es_titular in lista_docentes:
            rel, created = SeccionDocente.objects.get_or_create(
                seccion=seccion,
                docente=doc,
                defaults={'es_titular': es_titular},
            )
            if not created and rel.es_titular != es_titular:
                rel.es_titular = es_titular
                rel.save(update_fields=['es_titular'])

    def create(self, validated_data):
        docente = validated_data.pop('docente_id', None)
        docentes = validated_data.pop('docentes_ids', None)
        if validated_data.get('anulada'):
            validated_data['es_visible'] = False
            validated_data['anulada_en'] = timezone.now()
        seccion = super().create(validated_data)
        self._sincronizar_docentes(seccion, docente=docente, docentes=docentes)
        return seccion

    def update(self, instance, validated_data):
        docente = validated_data.pop('docente_id', None)
        docentes = validated_data.pop('docentes_ids', None)

        if 'anulada' in validated_data:
            if validated_data['anulada']:
                validated_data['es_visible'] = False
                if not instance.anulada_en:
                    validated_data['anulada_en'] = timezone.now()
            else:
                validated_data['anulada_en'] = None
                if 'motivo_anulacion' not in validated_data:
                    validated_data['motivo_anulacion'] = None

        seccion = super().update(instance, validated_data)
        self._sincronizar_docentes(seccion, docente=docente, docentes=docentes)
        return seccion


class SeccionDocenteSerializer(serializers.ModelSerializer):
    seccion = SeccionSerializer(read_only=True)
    docente = serializers.StringRelatedField(read_only=True)
    docente_info = serializers.SerializerMethodField()
    seccion_id = serializers.PrimaryKeyRelatedField(
        queryset=Seccion.objects.all(),
        source='seccion',
        write_only=True,
    )
    docente_id = serializers.PrimaryKeyRelatedField(
        queryset=PerfilDocente.objects.all(),
        source='docente',
        write_only=True,
    )

    class Meta:
        model = SeccionDocente
        fields = [
            'id',
            'seccion',
            'seccion_id',
            'docente',
            'docente_info',
            'docente_id',
            'es_titular',
        ]

    def get_docente_info(self, obj):
        if not obj.docente_id:
            return None
        return _serializar_docente_asignado(obj)


class InscripcionSerializer(serializers.ModelSerializer):
    seccion = SeccionSerializer(read_only=True)
    estudiante = serializers.StringRelatedField(read_only=True)
    estado = EstadoInscripcionSerializer(read_only=True)
    seccion_id = serializers.PrimaryKeyRelatedField(
        queryset=Seccion.objects.all(),
        source='seccion',
        write_only=True,
    )
    estudiante_id = serializers.PrimaryKeyRelatedField(
        queryset=PerfilEstudiante.objects.all(),
        source='estudiante',
        write_only=True,
    )
    estado_id = serializers.PrimaryKeyRelatedField(
        queryset=EstadoInscripcion.objects.all(),
        source='estado',
        write_only=True,
    )

    class Meta:
        model = Inscripcion
        fields = [
            'id',
            'seccion',
            'seccion_id',
            'estudiante',
            'estudiante_id',
            'estado',
            'estado_id',
            'creado_en',
        ]


class EntregaAcademicaSerializer(serializers.ModelSerializer):
    archivo = serializers.FileField(validators=[validador_extensiones, validar_tamanio_archivo])

    class Meta:
        model = EntregaAcademica
        fields = ['id', 'titulo', 'archivo', 'fecha_creacion']


class AnuncioAcademicoSerializer(serializers.ModelSerializer):
    autor = serializers.StringRelatedField(read_only=True)

    class Meta:
        model = AnuncioAcademico
        fields = ['id', 'titulo', 'contenido', 'autor', 'fecha_publicacion', 'dirigido_a']
        read_only_fields = ['autor', 'fecha_publicacion']


# --- SERIALIZADORES PARA TAREAS Y ENTREGAS CON BORRADOR ---

class TareaSerializer(serializers.ModelSerializer):
    class Meta:
        model = Tarea
        fields = [
            'id',
            'titulo',
            'descripcion',
            'fecha_cierre',
            'permite_atrasados',
            'aplica_penalizacion_atraso',
        ]


class EntregaTareaSerializer(serializers.ModelSerializer):
    archivo = serializers.FileField(
        validators=[validador_extensiones, validar_tamanio_archivo],
        required=False
    )
    tarea_detalles = TareaSerializer(source='tarea', read_only=True)

    class Meta:
        model = EntregaTarea
        fields = [
            'id', 
            'tarea', 
            'tarea_detalles', 
            'estudiante', 
            'archivo', 
            'estado',
            'comentario_estudiante', 
            'fecha_envio',
            'fecha_modificacion',
            'fecha_envio_definitivo', 
            'es_fuera_de_plazo',
            'exonerado_penalizacion',     
            'calificacion_original',       
            'calificacion_final'
        ]
        read_only_fields = [
            'estudiante', 
            'estado', 
            'fecha_envio',
            'fecha_modificacion', 
            'fecha_envio_definitivo', 
            'es_fuera_de_plazo'
        ]

def validate(self, data):
        # Si la instancia ya existe, evaluamos las restricciones según su estado actual
        if self.instance:
            # Si está ENVIADO o EN_REVISION, el estudiante no puede modificarlo directamente
            if self.instance.estado in [EntregaTarea.EstadoEntrega.ENVIADO, EntregaTarea.EstadoEntrega.EN_REVISION]:
                raise serializers.ValidationError(
                    "Esta entrega se encuentra enviada o en proceso de revisión y no puede ser modificada."
                )
            
            # Si el estado es REABIERTA, permitimos que el estudiante edite o reenvíe su tarea
            # Opcionalmente, podrías cambiar el estado de regreso a BORRADOR al momento de actualizar:
            # data['estado'] = EntregaTarea.EstadoEntrega.BORRADOR
            
        return data