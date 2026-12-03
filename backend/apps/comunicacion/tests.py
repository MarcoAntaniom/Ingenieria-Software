from django.test import TestCase

# Create your tests here.


# --- Retroalimentacion Evaluacion 3: arreglos de mensajeria ---
from rest_framework.test import APIClient  # noqa: E402
from django.test import TestCase  # noqa: E402
from apps.usuarios.models import Roles, Usuarios  # noqa: E402
from apps.comunicacion.models import Conversacion, MensajeDirecto  # noqa: E402


class MensajeriaTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        rol = Roles.objects.create(codigo='ESTUDIANTE', nombre='Estudiante', descripcion='Alumno')
        mk = lambda n: Usuarios.objects.create(rut=f'{n}-0', nombres=f'U{n}', apellidos='T', correo_institucional=f'u{n}@u.cl', password_hash='x', rol=rol)
        cls.a, cls.b, cls.c = mk(1), mk(2), mk(3)

    def cli(self, user):
        c = APIClient()
        c.force_authenticate(user=user)
        return c

    def test_crear_conversacion_1a1_reutiliza_existente(self):
        r1 = self.cli(self.a).post('/api/v1/comunicacion/conversaciones/', {'participantes_ids': [self.b.id]}, format='json')
        self.assertEqual(r1.status_code, 201, r1.data)
        r2 = self.cli(self.b).post('/api/v1/comunicacion/conversaciones/', {'participantes_ids': [self.a.id]}, format='json')
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r1.data['id'], r2.data['id'])
        self.assertEqual(Conversacion.objects.count(), 1)

    def test_no_se_puede_crear_conversacion_solo_contigo(self):
        r = self.cli(self.a).post('/api/v1/comunicacion/conversaciones/', {'participantes_ids': [self.a.id]}, format='json')
        self.assertEqual(r.status_code, 400)

    def test_conversacion_grupal_y_privacidad(self):
        r = self.cli(self.a).post('/api/v1/comunicacion/conversaciones/', {'participantes_ids': [self.b.id, self.c.id], 'titulo': 'Grupo'}, format='json')
        self.assertEqual(r.status_code, 201)
        self.assertTrue(r.data['es_grupal'])
        otra = self.cli(self.a).post('/api/v1/comunicacion/conversaciones/', {'participantes_ids': [self.b.id]}, format='json').data['id']
        self.assertEqual(self.cli(self.c).get(f'/api/v1/comunicacion/conversaciones/{otra}/').status_code, 404)

    def test_mensajes_se_envian_cifrados_se_leen_y_no_se_editan(self):
        conv = self.cli(self.a).post('/api/v1/comunicacion/conversaciones/', {'participantes_ids': [self.b.id]}, format='json').data['id']
        env = self.cli(self.a).post('/api/v1/comunicacion/mensajes-directos/', {'conversacion': conv, 'contenido': 'Hola'}, format='json')
        self.assertEqual(env.status_code, 201, env.data)
        self.assertEqual(env.data['contenido'], 'Hola')
        self.assertNotEqual(MensajeDirecto.objects.get().contenido, 'Hola')
        vacio = self.cli(self.a).post('/api/v1/comunicacion/mensajes-directos/', {'conversacion': conv, 'contenido': ' '}, format='json')
        self.assertEqual(vacio.status_code, 400)
        ajeno = self.cli(self.c).post('/api/v1/comunicacion/mensajes-directos/', {'conversacion': conv, 'contenido': 'x'}, format='json')
        self.assertEqual(ajeno.status_code, 400)
        mid = env.data['id']
        self.assertEqual(self.cli(self.b).patch(f'/api/v1/comunicacion/mensajes-directos/{mid}/', {'contenido': 'x'}, format='json').status_code, 405)
        self.assertEqual(self.cli(self.b).delete(f'/api/v1/comunicacion/mensajes-directos/{mid}/').status_code, 405)

    def test_no_leidos_y_marcar_leida(self):
        conv = self.cli(self.a).post('/api/v1/comunicacion/conversaciones/', {'participantes_ids': [self.b.id]}, format='json').data['id']
        self.cli(self.a).post('/api/v1/comunicacion/mensajes-directos/', {'conversacion': conv, 'contenido': 'Uno'}, format='json')
        self.assertEqual(self.cli(self.b).get(f'/api/v1/comunicacion/conversaciones/{conv}/').data['no_leidos'], 1)
        self.assertEqual(self.cli(self.b).post(f'/api/v1/comunicacion/conversaciones/{conv}/marcar-leida/').data['marcados'], 1)
        self.assertEqual(self.cli(self.b).get(f'/api/v1/comunicacion/conversaciones/{conv}/').data['no_leidos'], 0)


class PermisosForosAnunciosTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        from datetime import timedelta
        from django.utils import timezone
        from apps.academico.models import (Asignatura, Carrera, Departamento, EstadoInscripcion, Inscripcion,
                                           PeriodoAcademico, Seccion, SeccionDocente)
        from apps.usuarios.models import PerfilDocente, PerfilEstudiante
        hoy = timezone.now().date()
        carrera = Carrera.objects.create(codigo='C', nombre_carrera='C')
        depto = Departamento.objects.create(codigo='D', nombre='D')
        per = PeriodoAcademico.objects.create(codigo='P', fecha_inicio=hoy, fecha_fin=hoy, activo=True)
        asig = Asignatura.objects.create(carrera=carrera, codigo='A', nombre='A')
        cls.s1 = Seccion.objects.create(asignatura=asig, periodo_academico=per, numero_seccion=1)
        cls.s2 = Seccion.objects.create(asignatura=asig, periodo_academico=per, numero_seccion=2)
        roles = {c: Roles.objects.create(nombre=c, codigo=c, descripcion=c) for c in ('DOCENTE', 'ESTUDIANTE')}
        mk = lambda n, r: Usuarios.objects.create(rut=f'{n}-0', nombres=n, apellidos='T', correo_institucional=f'{n}@u.cl', password_hash='x', rol=roles[r])
        cls.doc, cls.doc2, cls.est, cls.ajeno = mk('d1', 'DOCENTE'), mk('d2', 'DOCENTE'), mk('e1', 'ESTUDIANTE'), mk('e2', 'ESTUDIANTE')
        SeccionDocente.objects.create(seccion=cls.s1, docente=PerfilDocente.objects.create(usuario=cls.doc, departamento=depto))
        PerfilDocente.objects.create(usuario=cls.doc2, departamento=depto)
        pe = PerfilEstudiante.objects.create(usuario=cls.est, carrera=carrera, nivel=1, anio_ingreso=2024)
        PerfilEstudiante.objects.create(usuario=cls.ajeno, carrera=carrera, nivel=1, anio_ingreso=2024)
        Inscripcion.objects.create(seccion=cls.s1, estudiante=pe, estado=EstadoInscripcion.objects.create(codigo='EN_CURSO'))

    def cli(self, user):
        c = APIClient()
        c.force_authenticate(user=user)
        return c

    def test_anuncios_solo_docente_de_la_seccion_con_filtros_y_sin_duplicados(self):
        datos = {'seccion': self.s1.id, 'titulo': 'Aviso', 'contenido': 'x'}
        self.assertEqual(self.cli(self.est).post('/api/v1/comunicacion/anuncios/', datos, format='json').status_code, 403)
        self.assertEqual(self.cli(self.doc2).post('/api/v1/comunicacion/anuncios/', datos, format='json').status_code, 403)
        self.assertEqual(self.cli(self.doc).post('/api/v1/comunicacion/anuncios/', datos, format='json').status_code, 201)
        self.assertEqual(self.cli(self.doc).post('/api/v1/comunicacion/anuncios/', datos, format='json').status_code, 400)
        lista = lambda u, q='': self.cli(u).get('/api/v1/comunicacion/anuncios/' + q).data
        n = lambda d: len(d['results'] if isinstance(d, dict) else d)
        self.assertEqual(n(lista(self.est)), 1)
        self.assertEqual(n(lista(self.ajeno)), 0)
        self.assertEqual(n(lista(self.doc, f'?seccion={self.s2.id}')), 0)

    def test_foros_membresia_y_edicion_solo_del_creador(self):
        r = self.cli(self.doc).post('/api/v1/comunicacion/foros/', {'seccion': self.s1.id, 'titulo': 'Dudas'}, format='json')
        self.assertEqual(r.status_code, 201)
        fid = r.data['id']
        self.assertEqual(self.cli(self.doc).post('/api/v1/comunicacion/foros/', {'seccion': self.s1.id, 'titulo': 'dudas'}, format='json').status_code, 400)
        self.assertEqual(self.cli(self.ajeno).post('/api/v1/comunicacion/foros/', {'seccion': self.s1.id, 'titulo': 'Otro'}, format='json').status_code, 403)
        self.assertEqual(self.cli(self.doc2).patch(f'/api/v1/comunicacion/foros/{fid}/', {'titulo': 'Hack'}, format='json').status_code, 404)
        self.assertEqual(self.cli(self.ajeno).delete(f'/api/v1/comunicacion/foros/{fid}/').status_code, 404)
        self.assertEqual(self.cli(self.ajeno).post('/api/v1/comunicacion/temas/', {'foro': fid, 'titulo': 'T', 'contenido': 'c'}, format='json').status_code, 403)
        self.assertEqual(self.cli(self.est).post('/api/v1/comunicacion/temas/', {'foro': fid, 'titulo': 'T', 'contenido': 'c'}, format='json').status_code, 201)
