from django.db import transaction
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

    class Meta:
        model = Seccion
        fields = [
            'id',
            'asignatura',
            'asignatura_id',
            'periodo_academico',
            'periodo_academico_id',
            'numero_seccion',
            'docente_titular_id',
            'anulada',
            'anulada_en',
        ]
        read_only_fields = ['anulada', 'anulada_en']

    # Al crear la seccion el docente titular es obligatorio; no se persiste en Seccion (la vista crea SeccionDocente).
    docente_titular_id = serializers.PrimaryKeyRelatedField(
        queryset=PerfilDocente.objects.all(),
        write_only=True,
        required=False,
    )

    def validate(self, attrs):
        if self.instance is None and not attrs.get('docente_titular_id'):
            raise serializers.ValidationError(
                {'docente_titular_id': 'Debes asignar un docente titular a la sección.'}
            )
        return attrs

    def create(self, validated_data):
        docente = validated_data.pop('docente_titular_id')
        with transaction.atomic():
            seccion = super().create(validated_data)
            SeccionDocente.objects.create(seccion=seccion, docente=docente, es_titular=True)
        return seccion

    def update(self, instance, validated_data):
        validated_data.pop('docente_titular_id', None)
        return super().update(instance, validated_data)


class SeccionDocenteSerializer(serializers.ModelSerializer):
    seccion = SeccionSerializer(read_only=True)
    docente = serializers.StringRelatedField(read_only=True)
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
        fields = ['id', 'seccion', 'seccion_id', 'docente', 'docente_id', 'es_titular']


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
    seccion = serializers.PrimaryKeyRelatedField(
        queryset=Seccion.objects.all(),
        required=False,
        allow_null=True,
    )
    curso = serializers.SerializerMethodField()
    creado_por = serializers.StringRelatedField(read_only=True)

    class Meta:
        model = Tarea
        fields = [
            'id',
            'titulo',
            'descripcion',
            'fecha_cierre',
            'permite_atrasados',
            'aplica_penalizacion_atraso',
            'seccion',
            'curso',
            'creado_por',
            'creado_en',
        ]
        read_only_fields = ['creado_por', 'creado_en']

    def get_curso(self, obj):
        seccion = obj.seccion
        if seccion is None:
            return None
        return f'{seccion.asignatura.codigo} · {seccion.asignatura.nombre} · Sec. {seccion.numero_seccion}'

    def validate_titulo(self, value):
        value = (value or '').strip()
        if len(value) < 3:
            raise serializers.ValidationError('El título debe tener al menos 3 caracteres.')
        return value

    def validate(self, attrs):
        creando = self.instance is None
        if creando and not attrs.get('seccion'):
            raise serializers.ValidationError({'seccion': 'Debes seleccionar la sección de la tarea.'})
        seccion_destino = attrs.get('seccion') or getattr(self.instance, 'seccion', None)
        if seccion_destino is not None and seccion_destino.anulada and (creando or 'seccion' in attrs):
            raise serializers.ValidationError({'seccion': 'La sección está anulada y no admite nuevas tareas.'})
        titulo = attrs.get('titulo')
        if titulo and seccion_destino is not None:
            repetidas = Tarea.objects.filter(seccion=seccion_destino, titulo__iexact=titulo)
            if self.instance is not None:
                repetidas = repetidas.exclude(pk=self.instance.pk)
            if repetidas.exists():
                raise serializers.ValidationError({'titulo': 'Ya existe una tarea con este título en la sección.'})
        fecha = attrs.get('fecha_cierre')
        if fecha and (creando or fecha != self.instance.fecha_cierre) and fecha <= timezone.now():
            raise serializers.ValidationError({'fecha_cierre': 'La fecha límite debe ser posterior a la fecha y hora actuales.'})
        if attrs.get('aplica_penalizacion_atraso') and not attrs.get(
            'permite_atrasados', getattr(self.instance, 'permite_atrasados', False)
        ):
            raise serializers.ValidationError(
                {'aplica_penalizacion_atraso': 'La penalización solo aplica si se permiten entregas fuera de plazo.'}
            )
        return attrs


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
            'es_fuera_de_plazo',
            'tarea',
            'exonerado_penalizacion',
            'calificacion_original',
            'calificacion_final',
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