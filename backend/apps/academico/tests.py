from django.test import SimpleTestCase
from django.urls import resolve


class AcademicApiEndpointTests(SimpleTestCase):
    def test_new_academic_models_have_list_and_detail_endpoints(self):
        endpoint_paths = (
            '/api/v1/academico/entregas-academicas/',
            '/api/v1/academico/entregas-academicas/1/',
            '/api/v1/academico/anuncios-academicos/',
            '/api/v1/academico/anuncios-academicos/1/',
            '/api/v1/academico/tareas/',
            '/api/v1/academico/tareas/1/',
            '/api/v1/academico/entregas-tareas/',
        )

        for endpoint_path in endpoint_paths:
            with self.subTest(endpoint_path=endpoint_path):
                self.assertIsNotNone(resolve(endpoint_path))
from django.test import TestCase
from django.utils import timezone
from apps.academico.models import Carrera, PeriodoAcademico, Asignatura, Seccion

class AcademicoModelTests(TestCase):
    def setUp(self):
        self.carrera = Carrera.objects.create(
            codigo='INF-2023',
            nombre_carrera='Ingeniería Civil en Informática'
        )
        self.periodo = PeriodoAcademico.objects.create(
            codigo='2026-1',
            fecha_inicio=timezone.now().date(),
            fecha_fin=timezone.now().date(),
            activo=True
        )
        self.asignatura = Asignatura.objects.create(
            codigo='INF-321',
            nombre='Ingeniería de Software y Arquitectura',
            carrera=self.carrera
        )

    def test_asignatura_creation(self):
        self.assertEqual(str(self.asignatura), 'Ingeniería de Software y Arquitectura (INF-321)')
        self.assertEqual(self.asignatura.codigo, 'INF-321')

    def test_seccion_creation(self):
        seccion = Seccion.objects.create(
            asignatura=self.asignatura,
            periodo_academico=self.periodo,
            numero_seccion=1
        )
        self.assertEqual(seccion.numero_seccion, 1)
        self.assertEqual(seccion.asignatura.codigo, 'INF-321')
        self.assertEqual(str(seccion), 'INF-321 - Sec. 1 (2026-1)')



# --- Crear tarea (docente) y entregar tarea (estudiante) ---
from datetime import timedelta  # noqa: E402

from django.core.files.uploadedfile import SimpleUploadedFile  # noqa: E402
from django.test import override_settings  # noqa: E402
from rest_framework.test import APIClient  # noqa: E402

from apps.academico.models import Departamento, EstadoInscripcion, Inscripcion, SeccionDocente, Tarea  # noqa: E402
from apps.usuarios.models import PerfilDocente, PerfilEstudiante, Roles, Usuarios  # noqa: E402

MEMORY_STORAGES = {
    'default': {'BACKEND': 'django.core.files.storage.InMemoryStorage'},
    'staticfiles': {'BACKEND': 'django.contrib.staticfiles.storage.StaticFilesStorage'},
}


@override_settings(STORAGES=MEMORY_STORAGES)
class TareaEntregaFlowTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        hoy = timezone.now().date()
        cls.carrera = Carrera.objects.create(codigo='INF', nombre_carrera='Informática')
        cls.depto = Departamento.objects.create(codigo='DI', nombre='Informática')
        cls.periodo = PeriodoAcademico.objects.create(codigo='2026-2', fecha_inicio=hoy, fecha_fin=hoy, activo=True)
        cls.asignatura = Asignatura.objects.create(carrera=cls.carrera, codigo='INF-321', nombre='Ingeniería de Software')
        cls.seccion = Seccion.objects.create(asignatura=cls.asignatura, periodo_academico=cls.periodo, numero_seccion=1)
        cls.otra_seccion = Seccion.objects.create(asignatura=cls.asignatura, periodo_academico=cls.periodo, numero_seccion=2)

        roles = {c: Roles.objects.create(nombre=c.title(), codigo=c, descripcion=c) for c in ('ADMIN', 'DOCENTE', 'ESTUDIANTE')}

        def usuario(rut, correo, rol):
            return Usuarios.objects.create(rut=rut, nombres='Nombre', apellidos=rol, correo_institucional=correo, password_hash='x', rol=roles[rol])

        cls.docente = usuario('1-9', 'doc@u.cl', 'DOCENTE')
        cls.otro_docente = usuario('2-7', 'doc2@u.cl', 'DOCENTE')
        cls.estudiante = usuario('3-5', 'est@u.cl', 'ESTUDIANTE')
        cls.ajeno = usuario('4-3', 'ajeno@u.cl', 'ESTUDIANTE')
        pd = PerfilDocente.objects.create(usuario=cls.docente, departamento=cls.depto)
        PerfilDocente.objects.create(usuario=cls.otro_docente, departamento=cls.depto)
        pe = PerfilEstudiante.objects.create(usuario=cls.estudiante, carrera=cls.carrera, nivel=5, anio_ingreso=2023)
        PerfilEstudiante.objects.create(usuario=cls.ajeno, carrera=cls.carrera, nivel=5, anio_ingreso=2023)
        SeccionDocente.objects.create(seccion=cls.seccion, docente=pd)
        estado = EstadoInscripcion.objects.create(codigo='EN_CURSO')
        Inscripcion.objects.create(seccion=cls.seccion, estudiante=pe, estado=estado)

    def client_for(self, user):
        client = APIClient()
        client.force_authenticate(user=user)
        return client

    def payload(self, **extra):
        data = {
            'titulo': 'Hito 2',
            'descripcion': 'Entrega en ZIP',
            'fecha_cierre': (timezone.now() + timedelta(days=3)).isoformat(),
            'permite_atrasados': False,
            'seccion': self.seccion.id,
        }
        data.update(extra)
        return data

    def test_docente_crea_tarea_en_su_seccion(self):
        r = self.client_for(self.docente).post('/api/v1/academico/tareas/', self.payload(), format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertEqual(Tarea.objects.get().creado_por_id, self.docente.id)

    def test_estudiante_no_puede_crear_tarea(self):
        r = self.client_for(self.estudiante).post('/api/v1/academico/tareas/', self.payload(), format='json')
        self.assertEqual(r.status_code, 403)

    def test_docente_no_crea_en_seccion_ajena(self):
        r = self.client_for(self.docente).post('/api/v1/academico/tareas/', self.payload(seccion=self.otra_seccion.id), format='json')
        self.assertEqual(r.status_code, 403)

    def test_validaciones_de_tarea(self):
        c = self.client_for(self.docente)
        pasado = (timezone.now() - timedelta(days=1)).isoformat()
        self.assertEqual(c.post('/api/v1/academico/tareas/', self.payload(fecha_cierre=pasado), format='json').status_code, 400)
        self.assertEqual(c.post('/api/v1/academico/tareas/', self.payload(seccion=None), format='json').status_code, 400)
        self.assertEqual(c.post('/api/v1/academico/tareas/', self.payload(titulo=' a '), format='json').status_code, 400)
        r = c.post('/api/v1/academico/tareas/', self.payload(aplica_penalizacion_atraso=True), format='json')
        self.assertEqual(r.status_code, 400)

    def test_estudiante_solo_ve_tareas_de_su_seccion(self):
        self.client_for(self.docente).post('/api/v1/academico/tareas/', self.payload(), format='json')
        propias = self.client_for(self.estudiante).get('/api/v1/academico/tareas/')
        ajenas = self.client_for(self.ajeno).get('/api/v1/academico/tareas/')
        self.assertEqual(propias.data['count'], 1)
        self.assertEqual(ajenas.data['count'], 0)

    def test_flujo_completo_de_entrega(self):
        tarea = self.client_for(self.docente).post('/api/v1/academico/tareas/', self.payload(), format='json').data
        est = self.client_for(self.estudiante)

        pend = est.get('/api/v1/academico/entregas-tareas/mis-pendientes/')
        self.assertEqual([t['tarea_id'] for t in pend.data], [tarea['id']])

        sin_archivo = est.post(f"/api/v1/academico/entregas-tareas/guardar-borrador/", {'tarea': tarea['id']}, format='multipart')
        self.assertEqual(sin_archivo.status_code, 200)
        entrega_id = sin_archivo.data['id']
        self.assertEqual(est.post(f'/api/v1/academico/entregas-tareas/{entrega_id}/confirmar-envio/').status_code, 400)

        malo = SimpleUploadedFile('virus.exe', b'x')
        self.assertEqual(est.post('/api/v1/academico/entregas-tareas/guardar-borrador/', {'tarea': tarea['id'], 'archivo': malo}, format='multipart').status_code, 400)

        bueno = SimpleUploadedFile('informe.pdf', b'%PDF-1.4 test', content_type='application/pdf')
        ok = est.post('/api/v1/academico/entregas-tareas/guardar-borrador/', {'tarea': tarea['id'], 'archivo': bueno}, format='multipart')
        self.assertEqual(ok.status_code, 200, ok.data)

        env = est.post(f'/api/v1/academico/entregas-tareas/{entrega_id}/confirmar-envio/')
        self.assertEqual(env.status_code, 200, env.data)
        self.assertEqual(env.data['comprobante']['estado'], 'ENVIADO')

        # Ya enviada: no admite más cambios ni aparece como pendiente
        otra = SimpleUploadedFile('otro.pdf', b'%PDF', content_type='application/pdf')
        self.assertEqual(est.post('/api/v1/academico/entregas-tareas/guardar-borrador/', {'tarea': tarea['id'], 'archivo': otra}, format='multipart').status_code, 400)
        self.assertEqual(est.get('/api/v1/academico/entregas-tareas/mis-pendientes/').data, [])

    def test_estudiante_ajeno_no_puede_entregar(self):
        tarea = self.client_for(self.docente).post('/api/v1/academico/tareas/', self.payload(), format='json').data
        r = self.client_for(self.ajeno).post('/api/v1/academico/entregas-tareas/guardar-borrador/', {'tarea': tarea['id']}, format='multipart')
        self.assertEqual(r.status_code, 400)

    def test_no_se_puede_editar_la_entrega_directamente(self):
        tarea = self.client_for(self.docente).post('/api/v1/academico/tareas/', self.payload(), format='json').data
        est = self.client_for(self.estudiante)
        entrega_id = est.post('/api/v1/academico/entregas-tareas/guardar-borrador/', {'tarea': tarea['id']}, format='multipart').data['id']
        r = est.patch(f'/api/v1/academico/entregas-tareas/{entrega_id}/', {'calificacion_final': '7.0'}, format='json')
        self.assertEqual(r.status_code, 405)

    def test_no_se_elimina_tarea_con_entregas(self):
        docente = self.client_for(self.docente)
        tarea = docente.post('/api/v1/academico/tareas/', self.payload(), format='json').data
        self.client_for(self.estudiante).post('/api/v1/academico/entregas-tareas/guardar-borrador/', {'tarea': tarea['id']}, format='multipart')
        self.assertEqual(docente.delete(f"/api/v1/academico/tareas/{tarea['id']}/").status_code, 409)


# --- Retroalimentacion Evaluacion 3: secciones, anulacion, consultas con filtros ---
@override_settings(STORAGES=MEMORY_STORAGES)
class RetroalimentacionSeccionesTests(TareaEntregaFlowTests):
    @classmethod
    def setUpTestData(cls):
        super().setUpTestData()
        cls.admin = Usuarios.objects.create(
            rut='5-1', nombres='Ada', apellidos='Admin', correo_institucional='admin@u.cl',
            password_hash='x', rol=Roles.objects.get(codigo='ADMIN'),
        )

    def seccion_payload(self, **extra):
        data = {
            'asignatura_id': self.asignatura.id,
            'periodo_academico_id': self.periodo.id,
            'numero_seccion': 9,
            'docente_titular_id': self.docente.perfil_docente.id,
        }
        data.update(extra)
        return data

    def test_crear_seccion_exige_docente_titular_y_lo_asigna(self):
        admin = self.client_for(self.admin)
        sin_docente = self.seccion_payload()
        del sin_docente['docente_titular_id']
        self.assertEqual(admin.post('/api/v1/academico/secciones/', sin_docente, format='json').status_code, 400)

        r = admin.post('/api/v1/academico/secciones/', self.seccion_payload(), format='json')
        self.assertEqual(r.status_code, 201, r.data)
        self.assertTrue(SeccionDocente.objects.filter(seccion_id=r.data['id'], docente=self.docente.perfil_docente, es_titular=True).exists())

    def test_solo_admin_gestiona_secciones_y_asignaciones(self):
        for user in (self.docente, self.estudiante):
            c = self.client_for(user)
            self.assertEqual(c.post('/api/v1/academico/secciones/', self.seccion_payload(), format='json').status_code, 403)
            self.assertEqual(c.post('/api/v1/academico/secciones-docentes/', {
                'seccion_id': self.otra_seccion.id, 'docente_id': self.otro_docente.perfil_docente.id}, format='json').status_code, 403)
            self.assertEqual(c.get('/api/v1/academico/secciones/').status_code, 200)

    def test_admin_asigna_docente_a_seccion(self):
        r = self.client_for(self.admin).post('/api/v1/academico/secciones-docentes/', {
            'seccion_id': self.otra_seccion.id, 'docente_id': self.otro_docente.perfil_docente.id}, format='json')
        self.assertEqual(r.status_code, 201, r.data)

    def test_anular_seccion_bloquea_tareas_y_entregas_y_conserva_historial(self):
        tarea = Tarea.objects.create(
            titulo='Hito', fecha_cierre=timezone.now() + timedelta(days=2), seccion=self.seccion, creado_por=self.docente)
        self.assertEqual(self.client_for(self.docente).post(f'/api/v1/academico/secciones/{self.seccion.id}/anular/').status_code, 403)

        r = self.client_for(self.admin).post(f'/api/v1/academico/secciones/{self.seccion.id}/anular/')
        self.assertEqual(r.status_code, 200, r.data)
        self.assertTrue(r.data['data']['anulada'])
        self.assertEqual(self.client_for(self.admin).post(f'/api/v1/academico/secciones/{self.seccion.id}/anular/').status_code, 409)
        self.assertTrue(Tarea.objects.filter(pk=tarea.pk).exists())
        self.assertTrue(Inscripcion.objects.filter(seccion=self.seccion).exists())

        nueva = self.client_for(self.docente).post('/api/v1/academico/tareas/', self.payload(), format='json')
        self.assertEqual(nueva.status_code, 400)
        borrador = self.client_for(self.estudiante).post(
            '/api/v1/academico/entregas-tareas/guardar-borrador/', {'tarea': tarea.id}, format='multipart')
        self.assertEqual(borrador.status_code, 400)

    def test_seccion_con_historial_no_se_elimina_fisicamente(self):
        r = self.client_for(self.admin).delete(f'/api/v1/academico/secciones/{self.seccion.id}/')
        self.assertEqual(r.status_code, 409)

    def test_docente_elimina_tarea_sin_entregas(self):
        tarea = Tarea.objects.create(
            titulo='Borrar', fecha_cierre=timezone.now() + timedelta(days=2), seccion=self.seccion, creado_por=self.docente)
        self.assertEqual(self.client_for(self.docente).delete(f'/api/v1/academico/tareas/{tarea.id}/').status_code, 204)

    def test_consulta_de_tareas_entregadas_y_no_entregadas(self):
        from apps.academico.models import EntregaTarea
        t1 = Tarea.objects.create(titulo='Uno', fecha_cierre=timezone.now() + timedelta(days=2), seccion=self.seccion)
        t2 = Tarea.objects.create(titulo='Dos', fecha_cierre=timezone.now() + timedelta(days=3), seccion=self.seccion)
        EntregaTarea.objects.create(tarea=t1, estudiante=self.estudiante, estado=EntregaTarea.EstadoEntrega.ENVIADO,
                                    archivo=SimpleUploadedFile('a.pdf', b'x'))
        est = self.client_for(self.estudiante)
        entregadas = est.get('/api/v1/academico/tareas/?estado_entrega=entregada').data
        pendientes = est.get('/api/v1/academico/tareas/?estado_entrega=no_entregada').data
        ids = lambda d: [x['id'] for x in (d['results'] if isinstance(d, dict) else d)]
        self.assertEqual(ids(entregadas), [t1.id])
        self.assertEqual(ids(pendientes), [t2.id])

    def test_docente_consulta_quienes_entregaron(self):
        from apps.academico.models import EntregaTarea
        t1 = Tarea.objects.create(titulo='Uno', fecha_cierre=timezone.now() + timedelta(days=2), seccion=self.seccion)
        doc = self.client_for(self.docente)
        todos = doc.get(f'/api/v1/academico/tareas/{t1.id}/estado-entregas/')
        self.assertEqual(todos.status_code, 200)
        self.assertEqual((todos.data['entregadas'], todos.data['no_entregadas']), (0, 1))
        EntregaTarea.objects.create(tarea=t1, estudiante=self.estudiante, estado=EntregaTarea.EstadoEntrega.ENVIADO,
                                    archivo=SimpleUploadedFile('a.pdf', b'x'))
        r = doc.get(f'/api/v1/academico/tareas/{t1.id}/estado-entregas/?estado=entregada')
        self.assertEqual([e['estudiante_id'] for e in r.data['estudiantes']], [self.estudiante.id])
        self.assertEqual(self.client_for(self.estudiante).get(f'/api/v1/academico/tareas/{t1.id}/estado-entregas/').status_code, 403)


@override_settings(STORAGES=MEMORY_STORAGES)
class TareaDuplicadosFechasNotificacionTests(TareaEntregaFlowTests):
    def test_no_permite_tarea_duplicada_en_la_seccion(self):
        c = self.client_for(self.docente)
        self.assertEqual(c.post('/api/v1/academico/tareas/', self.payload(), format='json').status_code, 201)
        self.assertEqual(c.post('/api/v1/academico/tareas/', self.payload(titulo='hito 2'), format='json').status_code, 400)

    def test_filtro_por_rango_de_fechas_de_cierre(self):
        Tarea.objects.create(titulo='Cercana', fecha_cierre=timezone.now() + timedelta(days=2), seccion=self.seccion)
        Tarea.objects.create(titulo='Lejana', fecha_cierre=timezone.now() + timedelta(days=20), seccion=self.seccion)
        hoy = timezone.now().date()
        def titulos(q):
            d = self.client_for(self.estudiante).get('/api/v1/academico/tareas/' + q)
            self.assertEqual(d.status_code, 200)
            return {t['titulo'] for t in (d.data['results'] if isinstance(d.data, dict) else d.data)}
        self.assertEqual(titulos(f'?fecha_hasta={hoy + timedelta(days=5)}'), {'Cercana'})
        self.assertEqual(titulos(f'?fecha_desde={hoy + timedelta(days=10)}'), {'Lejana'})
        self.assertEqual(self.client_for(self.estudiante).get('/api/v1/academico/tareas/?fecha_desde=ayer').status_code, 400)

    def test_publicar_tarea_encola_notificacion_a_la_seccion(self):
        from apps.notificaciones.models import SolicitudNotificacion
        r = self.client_for(self.docente).post('/api/v1/academico/tareas/', self.payload(), format='json')
        self.assertEqual(r.status_code, 201)
        self.assertTrue(SolicitudNotificacion.objects.filter(seccion=self.seccion, tipo__codigo='evaluacion').exists())
