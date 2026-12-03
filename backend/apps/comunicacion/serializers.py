from rest_framework import serializers
from .models import Anuncio, Foro, TemaForo, MensajeForo, Conversacion, MensajeDirecto
from apps.usuarios.models import Usuarios
from .crypto import descifrar_mensaje


class AnuncioSerializer(serializers.ModelSerializer):
    class Meta:
        model = Anuncio
        fields = [
            'id',
            'seccion',
            'autor',
            'titulo',
            'contenido',
            'fijado',
            'creado_en',
        ]
        read_only_fields = ['autor', 'creado_en']

    def validate_titulo(self, value):
        return (value or '').strip()

    def validate(self, attrs):
        seccion = attrs.get('seccion') or getattr(self.instance, 'seccion', None)
        titulo = attrs.get('titulo')
        if seccion is not None and titulo:
            repetidos = Anuncio.objects.filter(seccion=seccion, titulo__iexact=titulo)
            if self.instance is not None:
                repetidos = repetidos.exclude(pk=self.instance.pk)
            if repetidos.exists():
                raise serializers.ValidationError({'titulo': 'Ya existe un anuncio con este título en la sección.'})
        return attrs


class MensajeForoSerializer(serializers.ModelSerializer):
    autor_nombre = serializers.SerializerMethodField()
    respuestas = serializers.PrimaryKeyRelatedField(many=True, read_only=True)

    class Meta:
        model = MensajeForo
        fields = [
            'id', 
            'tema', 
            'autor', 
            'autor_nombre', 
            'mensaje_padre', 
            'respuestas',
            'contenido', 
            'creado_en', 
            'editado_en'
        ]
        read_only_fields = ['autor', 'creado_en', 'editado_en']

    def get_autor_nombre(self, obj):
        return f'{obj.autor.nombres} {obj.autor.apellidos}'.strip()


class TemaForoSerializer(serializers.ModelSerializer):
    autor_nombre = serializers.SerializerMethodField()
    mensajes_count = serializers.SerializerMethodField()

    class Meta:
        model = TemaForo
        fields = [
            'id', 
            'foro', 
            'autor', 
            'autor_nombre', 
            'titulo', 
            'contenido', 
            'cerrado', 
            'creado_en',
            'mensajes_count'
        ]
        read_only_fields = ['autor', 'creado_en']

    def get_autor_nombre(self, obj):
        return f'{obj.autor.nombres} {obj.autor.apellidos}'.strip()

    def get_mensajes_count(self, obj):
        return obj.mensajes.count()


class ForoSerializer(serializers.ModelSerializer):
    creado_por_nombre = serializers.SerializerMethodField()
    temas_count = serializers.SerializerMethodField()

    class Meta:
        model = Foro
        fields = [
            'id', 
            'seccion', 
            'creado_por', 
            'creado_por_nombre', 
            'titulo', 
            'descripcion', 
            'activo', 
            'creado_en',
            'temas_count'
        ]
        read_only_fields = ['creado_por', 'creado_en']

    def get_creado_por_nombre(self, obj):
        return f'{obj.creado_por.nombres} {obj.creado_por.apellidos}'.strip()

    def validate_titulo(self, value):
        return (value or '').strip()

    def validate(self, attrs):
        seccion = attrs.get('seccion') or getattr(self.instance, 'seccion', None)
        titulo = attrs.get('titulo')
        if seccion is not None and titulo:
            repetidos = Foro.objects.filter(seccion=seccion, titulo__iexact=titulo)
            if self.instance is not None:
                repetidos = repetidos.exclude(pk=self.instance.pk)
            if repetidos.exists():
                raise serializers.ValidationError({'titulo': 'Ya existe un foro con este título en la sección.'})
        return attrs

    def get_temas_count(self, obj):
        return obj.temas.count()


# --- NUEVO SERIALIZADOR PARA MENSAJERÍA PRIVADA CIFRADA ---

class MensajeDirectoSerializer(serializers.ModelSerializer):
    remitente_nombre = serializers.SerializerMethodField()
    contenido = serializers.SerializerMethodField()  # Sobrescribimos para descifrar en lectura

    class Meta:
        model = MensajeDirecto
        fields = [
            'id', 
            'conversacion', 
            'remitente', 
            'remitente_nombre', 
            'contenido', 
            'enviado_en'
        ]
        read_only_fields = ['remitente', 'enviado_en']

    def get_contenido(self, obj):
        # Desencripta el contenido cifrado de la base de datos al ser consultado
        return descifrar_mensaje(obj.contenido)

    def get_remitente_nombre(self, obj):
        return f'{obj.remitente.nombres} {obj.remitente.apellidos}'.strip()


class ConversacionSerializer(serializers.ModelSerializer):
    """Conversaciones privadas. Al crear, 'participantes' lista los IDs de usuarios invitados."""
    participantes = serializers.SerializerMethodField()
    participantes_ids = serializers.PrimaryKeyRelatedField(
        many=True,
        queryset=Usuarios.objects.filter(activo=True),
        write_only=True,
    )
    no_leidos = serializers.SerializerMethodField()

    class Meta:
        model = Conversacion
        fields = ['id', 'es_grupal', 'titulo', 'creado_por', 'creado_en', 'participantes', 'participantes_ids', 'no_leidos']
        read_only_fields = ['es_grupal', 'creado_por', 'creado_en']

    def get_participantes(self, obj):
        return [
            {
                'id': p.usuario_id,
                'nombre': f'{p.usuario.nombres} {p.usuario.apellidos}'.strip(),
                'es_administrador': p.es_administrador,
            }
            for p in obj.participantes.select_related('usuario')
        ]

    def get_no_leidos(self, obj):
        request = self.context.get('request')
        if request is None:
            return 0
        return (
            obj.mensajes.exclude(remitente=request.user)
            .exclude(lecturas__usuario=request.user)
            .count()
        )

    def validate_participantes_ids(self, usuarios):
        solicitante = self.context['request'].user
        otros = {u.pk for u in usuarios if u.pk != solicitante.pk}
        if not otros:
            raise serializers.ValidationError('Debes invitar al menos a otro usuario.')
        return list(otros)
