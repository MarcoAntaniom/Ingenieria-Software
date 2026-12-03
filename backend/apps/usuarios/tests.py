from django.test import TestCase
from django.contrib.auth.hashers import make_password
from rest_framework.test import APIClient
from rest_framework import status
from apps.usuarios.models import Roles, Usuarios

class LoginSecurityTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.rol_estudiante = Roles.objects.create(
            codigo='ESTUDIANTE',
            nombre='Estudiante',
            descripcion='Alumno regular'
        )
        self.usuario_activo = Usuarios.objects.create(
            rut='20.123.456-7',
            nombres='Esteban',
            apellidos='Morales Sepúlveda',
            correo_institucional='estudiante@universidad.cl',
            password_hash=make_password('PasswordSegura123!'),
            rol=self.rol_estudiante,
            activo=True
        )
        self.usuario_inactivo = Usuarios.objects.create(
            rut='19.876.543-2',
            nombres='Usuario',
            apellidos='Bloqueado',
            correo_institucional='bloqueado@universidad.cl',
            password_hash=make_password('PasswordSegura123!'),
            rol=self.rol_estudiante,
            activo=False
        )

    def test_login_exitoso_y_normalizacion(self):
        """El login debe funcionar con espacios accidentales y mayúsculas en el email."""
        response = self.client.post(
            '/api/v1/usuarios/login/',
            {
                'correo_institucional': '  ESTUDIANTE@UNIVERSIDAD.CL  ',
                'password': 'PasswordSegura123!'
            },
            format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        datos = response.data.get('datos', {})
        self.assertIn('access', datos)
        self.assertIn('refresh', datos)
        self.assertIn('usuario', datos)
        self.assertEqual(datos['usuario']['rol']['codigo'], 'ESTUDIANTE')

    def test_prevencion_enumeracion_usuario_inexistente(self):
        """Un usuario que no existe debe retornar 401 con mensaje genérico."""
        response = self.client.post(
            '/api/v1/usuarios/login/',
            {
                'correo_institucional': 'inexistente@universidad.cl',
                'password': 'PasswordSegura123!'
            },
            format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIn('Credenciales incorrectas', str(response.data))

    def test_prevencion_enumeracion_password_erroneo(self):
        """Una contraseña incorrecta debe retornar 401 con el MISMO mensaje genérico."""
        response = self.client.post(
            '/api/v1/usuarios/login/',
            {
                'correo_institucional': 'estudiante@universidad.cl',
                'password': 'PasswordEquivocada!'
            },
            format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIn('Credenciales incorrectas', str(response.data))

    def test_cuenta_inactiva_retorna_403(self):
        """Una cuenta inactiva o bloqueada debe retornar 403 Forbidden."""
        response = self.client.post(
            '/api/v1/usuarios/login/',
            {
                'correo_institucional': 'bloqueado@universidad.cl',
                'password': 'PasswordSegura123!'
            },
            format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn('inactiva', str(response.data).lower())

    def test_validacion_bad_request_campos_faltantes(self):
        """Peticiones sin contraseña o sin correo deben retornar 400 Bad Request."""
        response = self.client.post(
            '/api/v1/usuarios/login/',
            {'correo_institucional': 'estudiante@universidad.cl'},
            format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_validacion_bad_request_formato_email_invalido(self):
        """Emails con formato inválido deben ser rechazados con 400 Bad Request."""
        response = self.client.post(
            '/api/v1/usuarios/login/',
            {'correo_institucional': 'no-es-un-email', 'password': '123'},
            format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_estudiante_no_puede_modificar_datos_legales_403(self):
        """Un estudiante autenticado no puede alterar sus datos legales de identidad (403 Forbidden)."""
        self.client.force_authenticate(user=self.usuario_activo)
        # Intento de modificar nombre o RUT
        response = self.client.put(
            f'/api/v1/usuarios/update/{self.usuario_activo.id}/',
            {
                'nombres': 'Esteban Hacker',
                'rut': '11.111.111-1'
            },
            format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn('autorización', str(response.data))

    def test_estudiante_patch_bloqueado_403(self):
        """Un estudiante autenticado vía PATCH tampoco puede alterar datos oficiales."""
        self.client.force_authenticate(user=self.usuario_activo)
        response = self.client.patch(
            f'/api/v1/usuarios/update/{self.usuario_activo.id}/',
            {
                'correo_institucional': 'nuevo.correo@universidad.cl'
            },
            format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)


# --- Retroalimentacion Evaluacion 3: validacion de RUT y consultas con filtros ---
from apps.usuarios.validators import calcular_dv_rut, validar_rut  # noqa: E402
from django.core.exceptions import ValidationError  # noqa: E402


class RutValidacionTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.rol_admin = Roles.objects.create(codigo='ADMIN', nombre='Administrador', descripcion='Admin')
        self.rol_est = Roles.objects.create(codigo='ESTUDIANTE', nombre='Estudiante', descripcion='Alumno')
        self.admin = Usuarios.objects.create(
            rut='11.111.111-1', nombres='Ada', apellidos='Admin', correo_institucional='admin@u.cl',
            password_hash='x', rol=self.rol_admin)
        self.client.force_authenticate(user=self.admin)

    def payload(self, rut, correo='nuevo@u.cl'):
        return {'rut': rut, 'nombres': 'Nu', 'apellidos': 'Evo', 'correo_institucional': correo,
                'password_hash': 'Segura123!', 'rol_id': self.rol_est.id}

    def test_digito_verificador(self):
        self.assertEqual(calcular_dv_rut('12345678'), '5')
        self.assertEqual(calcular_dv_rut('11111111'), '1')
        self.assertEqual(calcular_dv_rut('7000013'), 'K')
        self.assertEqual(validar_rut('12.345.678-5'), '12345678-5')
        self.assertEqual(validar_rut('7000013-k'), '7000013-K')
        for malo in ('12.345.678-9', 'abc', '', '123', '12345678'):
            with self.subTest(rut=malo), self.assertRaises(ValidationError):
                validar_rut(malo)

    def test_crear_usuario_con_rut_valido_lo_normaliza(self):
        r = self.client.post('/api/v1/usuarios/create/', self.payload('12.345.678-5'), format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(r.data['usuario']['rut'], '12345678-5')

    def test_rechaza_rut_con_dv_incorrecto_y_duplicado(self):
        r = self.client.post('/api/v1/usuarios/create/', self.payload('12.345.678-9'), format='json')
        self.assertEqual(r.status_code, 400)
        self.assertIn('rut', r.data['error'])
        dup = self.client.post('/api/v1/usuarios/create/', self.payload('11111111-1', 'otro@u.cl'), format='json')
        self.assertEqual(dup.status_code, 400)

    def test_filtros_de_consulta_de_usuarios(self):
        Usuarios.objects.create(rut='3-5', nombres='Eva', apellidos='Alumna', correo_institucional='eva@u.cl',
                                password_hash='x', rol=self.rol_est, activo=False)
        def correos(qs):
            return {u['correo_institucional'] for u in self.client.get('/api/v1/usuarios/read/' + qs).data['datos']}
        self.assertEqual(correos('?rol=ESTUDIANTE'), {'eva@u.cl'})
        self.assertEqual(correos('?activo=false'), {'eva@u.cl'})
        self.assertEqual(correos('?activo=true'), {'admin@u.cl'})
        self.assertEqual(correos('?q=alumna'), {'eva@u.cl'})


class RbacUsuariosTests(TestCase):
    def setUp(self):
        self.rol_admin = Roles.objects.create(codigo='ADMIN', nombre='Administrador', descripcion='Admin')
        self.rol_est = Roles.objects.create(codigo='ESTUDIANTE', nombre='Estudiante', descripcion='Alumno')
        self.admin = Usuarios.objects.create(rut='11.111.111-1', nombres='Ada', apellidos='Admin', correo_institucional='admin@u.cl',
                                             password_hash='x', rol=self.rol_admin)
        self.est = Usuarios.objects.create(rut='3-5', nombres='Eva', apellidos='Alumna', correo_institucional='eva@u.cl',
                                           password_hash=make_password('Clave123!'), rol=self.rol_est)

    def cli(self, user):
        c = APIClient()
        c.force_authenticate(user=user)
        return c

    def test_estudiante_no_crea_ni_lista_usuarios(self):
        datos = {'rut': '7000013-K', 'nombres': 'X', 'apellidos': 'Y', 'correo_institucional': 'x@u.cl',
                 'password_hash': 'Clave123!', 'rol_id': self.rol_admin.id}
        self.assertEqual(self.cli(self.est).post('/api/v1/usuarios/create/', datos, format='json').status_code, 403)
        self.assertEqual(self.cli(self.est).get('/api/v1/usuarios/read/').status_code, 403)

    def test_estudiante_no_se_cambia_el_rol_pero_si_su_clave(self):
        url = f'/api/v1/usuarios/update/{self.est.id}/'
        self.assertEqual(self.cli(self.est).patch(url, {'rol_id': self.rol_admin.id}, format='json').status_code, 403)
        self.assertEqual(self.cli(self.est).patch(url, {'password_hash': 'NuevaClave456!'}, format='json').status_code, 200)
        login = APIClient().post('/api/v1/usuarios/login/', {'correo_institucional': 'eva@u.cl', 'password': 'NuevaClave456!'}, format='json')
        self.assertEqual(login.status_code, 200)
        self.est.refresh_from_db()
        self.assertNotEqual(self.est.password_hash, 'NuevaClave456!')
