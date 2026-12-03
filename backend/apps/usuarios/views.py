from django.db.models import Q
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status, permissions
from rest_framework_simplejwt.tokens import RefreshToken
from .models import Usuarios
from .permissions import es_admin
from .serializers import LoginSerializer, UsuarioSerializer, PerfilEstudianteSerializer, PerfilDocenteSerializer

# Vistas de los usuarios.

class LoginView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        return Response(
            {
                "mensaje": "Login exitoso",
                "datos": serializer.validated_data 
            },
            status=status.HTTP_200_OK
        )

class PerfilView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        serializer = UsuarioSerializer(request.user) # request tiene almacenado los datos del usuario que inicio sesión.
        return Response(
            {
                "mensaje": "Datos encontrados exitosamente",
                "datos": serializer.data
            },
            status=status.HTTP_200_OK
        )

class CustomTokenRefreshView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        refresh_token = request.data.get('refresh')

        # si no se entrega el token refresh retorna un error.
        if not refresh_token:
            return Response(
                {"detail": "Se requiere el token 'refresh'"},
                status=status.HTTP_400_BAD_REQUEST
            )

        try:
            refresh = RefreshToken(refresh_token) # Lee y válida el token.

            # Genera nuevos identificadores para el token.
            refresh.set_jti()
            refresh.set_exp()
            refresh.set_iat()

            return Response(
                {
                    "access": str(refresh.access_token),
                    "refresh": str(refresh)
                },
                status=status.HTTP_200_OK
            )

        except Exception:
            return Response(
                {
                    "detail": "El token de refresco es inválido o ha expirado."
                },
                status=status.HTTP_401_UNAUTHORIZED
            )

class UsuarioView(APIView):
    permission_classes = [permissions.IsAuthenticated] # Solo deja que un usuario logueado cree o modifique un usuario.

    def get(self, request):
        if not es_admin(request.user):
            return Response({"mensaje": "Permiso denegado: se requiere rol de administrador."}, status=status.HTTP_403_FORBIDDEN)
        usuarios = Usuarios.objects.select_related('rol').order_by('apellidos', 'nombres')

        # Consultas con filtros: ?rol=DOCENTE, ?activo=true|false, ?q=texto (nombre, RUT o correo).
        rol = request.query_params.get('rol')
        if rol:
            usuarios = usuarios.filter(rol__codigo__iexact=rol)
        activo = request.query_params.get('activo')
        if activo is not None and activo.lower() in ('true', 'false', '1', '0'):
            usuarios = usuarios.filter(activo=activo.lower() in ('true', '1'))
        texto = (request.query_params.get('q') or '').strip()
        if texto:
            usuarios = usuarios.filter(
                Q(nombres__icontains=texto)
                | Q(apellidos__icontains=texto)
                | Q(rut__icontains=texto)
                | Q(correo_institucional__icontains=texto)
            )

        serializer = UsuarioSerializer(
            usuarios,
            many=True
        )

        return Response (
            {
                "mensaje": "Datos enviados correctamente",
                "datos": serializer.data
            },
            status=status.HTTP_200_OK
        )

    def post(self, request):
        if not es_admin(request.user):
            return Response({"mensaje": "Permiso denegado: solo un administrador puede crear usuarios."}, status=status.HTTP_403_FORBIDDEN)
        serializer = UsuarioSerializer(data=request.data)

        if serializer.is_valid():
            # Guarda los datos en la base de datos.
            usuario = serializer.save()

            return Response(
                {
                    "mensaje": "Usuario creado exitosamente",
                    "usuario": UsuarioSerializer(usuario).data
                },
                status=status.HTTP_201_CREATED
            )

        # En caso de que algo no este correcto, no guarda los datos y manda error.
        return Response(
            {
                "mensaje": "Error al crear el usuario",
                "error": serializer.errors
            },
            status=status.HTTP_400_BAD_REQUEST
        )

    def put(self, request, pk):
        try:
            usuario = Usuarios.objects.get(pk=pk) # Obtiene el ID del usuario a modificar.
        except Usuarios.DoesNotExist:
            return Response(
                {
                    "mensaje": "El usuario no existe"
                },
                status=status.HTTP_404_NOT_FOUND
            )

        # Regla RBAC estricta: Un usuario con rol 'Estudiante' no puede alterar sus datos legales de identidad oficiales
        is_student = (
            getattr(request.user, 'rol', None) and 
            (request.user.rol.nombre.lower() == 'estudiante' or request.user.rol.codigo.upper() == 'ESTUDIANTE')
        )
        if is_student:
            legal_fields = {'rut', 'nombres', 'apellidos', 'correo_institucional', 'carrera', 'matricula', 'plan_estudios'}
            attempted_fields = set(request.data.keys()).intersection(legal_fields)
            if attempted_fields:
                return Response(
                    {
                        "mensaje": "Los estudiantes no tienen autorización para modificar sus datos legales de identidad oficiales. Para rectificaciones contacte a Registro Curricular.",
                        "error": "Permiso denegado (RBAC 403 Forbidden)",
                        "campos_bloqueados": list(attempted_fields)
                    },
                    status=status.HTTP_403_FORBIDDEN
                )

        # Solo el administrador edita cualquier usuario; el resto solo puede cambiar su propia contraseña.
        if not es_admin(request.user):
            if usuario.pk != request.user.pk or not set(request.data.keys()) <= {'password_hash'}:
                return Response(
                    {"mensaje": "Permiso denegado: solo puedes cambiar tu propia contraseña.", "error": "Permiso denegado (RBAC 403 Forbidden)"},
                    status=status.HTTP_403_FORBIDDEN,
                )

        # Validar los nuevos datos del usuario existente.
        serializer = UsuarioSerializer(
            usuario,
            data=request.data,
            partial=True
        )

        if serializer.is_valid():
            usuario_actualizado = serializer.save()

            return Response(
                {
                    "mensaje": "Usuario actualizado correctamente",
                    "datos": UsuarioSerializer(usuario_actualizado).data
                },
                status=status.HTTP_200_OK
            )

        return Response(
            {
                "mensaje": "Error al actualizar el usuario",
                "error": serializer.errors
            },
            status=status.HTTP_400_BAD_REQUEST
        )

    def patch(self, request, pk):
        return self.put(request, pk)

class PerfilEstudianteView(APIView):
    
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        # Si no es Administrador le niega la entrada.
        if request.user.rol.id != 1:
            return Response (
                {
                    "mensaje": "Permiso denegado"
                },
                status=status.HTTP_401_UNAUTHORIZED
            )
        
        serializer = PerfilEstudianteSerializer(data=request.data)

        if serializer.is_valid():
            perfil_estudiante = serializer.save()

            return Response(
                {
                    "mensaje": "Perfil creado exitosamente",
                    "perfil_estudiante": PerfilEstudianteSerializer(perfil_estudiante).data
                },
                status=status.HTTP_201_CREATED
            )

        return Response(
            {
                "mensaje": "Error al crear el perfil del estudiante",
                "error": serializer.errors
            },
            status=status.HTTP_400_BAD_REQUEST
        )

class PerfilDocenteView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if request.user.rol.id != 1:
            return Response (
                {
                    "mensaje": "Permiso denegado"
                },
                status=status.HTTP_401_UNAUTHORIZED
            )

        serializer = PerfilDocenteSerializer(data=request.data)

        if serializer.is_valid():
            perfil_docente = serializer.save()

            return Response(
                {
                    "mensaje": "Perfil creado exitosamente",
                    "perfil_docente": PerfilDocenteSerializer(perfil_docente).data
                },
                status=status.HTTP_201_CREATED
            )

        return Response(
            {
                "mensaje": "Error al crear el perfil del docente",
                "error": serializer.errors
            },
            status=status.HTTP_400_BAD_REQUEST
        )
