from django.core.exceptions import ValidationError as DjangoValidationError
from django.test import TestCase
from rest_framework.test import APIClient

from apps.academico.models import Carrera, Departamento
from .models import PerfilDocente, PerfilEstudiante, Roles, Usuarios


class UsuariosFiltrosTests(TestCase):
    def setUp(self):
        self.rol_admin = Roles.objects.create(nombre='Administrador', codigo='admin', descripcion='Admin')
        self.rol_docente = Roles.objects.create(nombre='Docente', codigo='docente', descripcion='Docente')
        self.rol_estudiante = Roles.objects.create(nombre='Estudiante', codigo='estudiante', descripcion='Estudiante')
        self.carrera = Carrera.objects.create(codigo='ING', nombre_carrera='Ingeniería')
        self.depto = Departamento.objects.create(codigo='DCC', nombre='Computación')

        self.admin = Usuarios.objects.create(
            rut='1-9', nombres='Carla', apellidos='Admin',
            correo_institucional='carla@inst.cl', password_hash='x', rol=self.rol_admin, activo=True,
        )
        self.doc = Usuarios.objects.create(
            rut='2-7', nombres='Pedro', apellidos='Docente',
            correo_institucional='pedro@inst.cl', password_hash='x', rol=self.rol_docente, activo=True,
        )
        PerfilDocente.objects.create(usuario=self.doc, departamento=self.depto)

        self.est = Usuarios.objects.create(
            rut='3-5', nombres='Sofía', apellidos='Rojas',
            correo_institucional='sofia@inst.cl', password_hash='x', rol=self.rol_estudiante, activo=False,
        )
        PerfilEstudiante.objects.create(usuario=self.est, carrera=self.carrera, nivel=2, anio_ingreso=2025)

    def test_filtrar_usuarios_por_busqueda_rol_activo_y_perfil(self):
        client = APIClient()
        client.force_authenticate(user=self.admin)

        resp_search = client.get('/api/v1/usuarios/read/?search=sofia')
        self.assertEqual(resp_search.status_code, 200)
        self.assertEqual(len(resp_search.data['datos']), 1)
        self.assertEqual(resp_search.data['datos'][0]['rut'], '3-5')

        resp_rol = client.get('/api/v1/usuarios/read/?rol=docente')
        self.assertEqual(len(resp_rol.data['datos']), 1)
        self.assertEqual(resp_rol.data['datos'][0]['id'], self.doc.id)

        resp_inactivo = client.get('/api/v1/usuarios/read/?activo=false')
        self.assertEqual(len(resp_inactivo.data['datos']), 1)
        self.assertEqual(resp_inactivo.data['datos'][0]['id'], self.est.id)

        resp_sin_perfil = client.get('/api/v1/usuarios/read/?perfil=sin_perfil')
        self.assertEqual(len(resp_sin_perfil.data['datos']), 1)
        self.assertEqual(resp_sin_perfil.data['datos'][0]['id'], self.admin.id)

    def test_validacion_rut_chileno_en_creacion_y_actualizacion(self):
        client = APIClient()
        client.force_authenticate(user=self.admin)

        # 1. RUT válido con puntos -> se guarda normalizado sin puntos
        resp_ok = client.post(
            '/api/v1/usuarios/create/',
            {
                'rut': '12.345.678-5',
                'nombres': 'Juan',
                'apellidos': 'Valdés',
                'correo_institucional': 'juan.valdes@inst.cl',
                'password_hash': 'ClaveSegura123',
                'rol_id': self.rol_estudiante.id,
            },
            format='json',
        )
        self.assertEqual(resp_ok.status_code, 201)
        self.assertEqual(resp_ok.data['usuario']['rut'], '12345678-5')
        user_id = resp_ok.data['usuario']['id']

        # 2. RUT válido con dígito verificador 'k' minúscula -> se normaliza a 'K'
        resp_k = client.post(
            '/api/v1/usuarios/create/',
            {
                'rut': '11.111.112-k',
                'nombres': 'Laura',
                'apellidos': 'Silva',
                'correo_institucional': 'laura.silva@inst.cl',
                'password_hash': 'ClaveSegura123',
                'rol_id': self.rol_estudiante.id,
            },
            format='json',
        )
        self.assertEqual(resp_k.status_code, 201)
        self.assertEqual(resp_k.data['usuario']['rut'], '11111112-K')

        # 3. RUT duplicado con distinto formato -> rechazado
        resp_dup = client.post(
            '/api/v1/usuarios/create/',
            {
                'rut': '12.345.678-5',
                'nombres': 'Otro',
                'apellidos': 'Usuario',
                'correo_institucional': 'otro@inst.cl',
                'password_hash': 'ClaveSegura123',
                'rol_id': self.rol_estudiante.id,
            },
            format='json',
        )
        self.assertEqual(resp_dup.status_code, 400)
        self.assertIn('ya existe', resp_dup.data['mensaje'].lower())

        # 4. RUT con dígito verificador incorrecto -> rechazado
        resp_bad_dv = client.post(
            '/api/v1/usuarios/create/',
            {
                'rut': '12.345.678-9',
                'nombres': 'Malo',
                'apellidos': 'DV',
                'correo_institucional': 'malo@inst.cl',
                'password_hash': 'ClaveSegura123',
                'rol_id': self.rol_estudiante.id,
            },
            format='json',
        )
        self.assertEqual(resp_bad_dv.status_code, 400)
        self.assertIn('dígito verificador', resp_bad_dv.data['mensaje'].lower())

        # 5. RUT manipulados / formatos inválidos -> todos rechazados
        for bad_rut in ('abc-1', '00000000-0', '123-4', '123456789-0', '12-345-678-5', ''):
            resp = client.post(
                '/api/v1/usuarios/create/',
                {
                    'rut': bad_rut,
                    'nombres': 'Test',
                    'apellidos': 'Bad',
                    'correo_institucional': f'bad_{abs(hash(bad_rut))}@inst.cl',
                    'password_hash': 'ClaveSegura123',
                    'rol_id': self.rol_estudiante.id,
                },
                format='json',
            )
            self.assertEqual(resp.status_code, 400, f'Debió rechazar RUT inválido: {bad_rut!r}')

        # 6. Manipulación al actualizar (PUT) con RUT inválido -> rechazado
        resp_put = client.put(
            f'/api/v1/usuarios/update/{user_id}/',
            {'rut': '12345678-9'},
            format='json',
        )
        self.assertEqual(resp_put.status_code, 400)
        self.assertIn('dígito verificador', resp_put.data['mensaje'].lower())

        # 7. Validador de modelo (full_clean) también rechaza RUT inválido
        modelo_invalido = Usuarios(
            rut='12345678-9',
            nombres='Model',
            apellidos='Invalid',
            correo_institucional='model@inst.cl',
            password_hash='x',
            rol=self.rol_estudiante,
        )
        with self.assertRaises(DjangoValidationError):
            modelo_invalido.full_clean()
