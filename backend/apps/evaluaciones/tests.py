import io
import zipfile
from datetime import date, timedelta
from decimal import Decimal
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.academico.models import (
    Asignatura,
    Carrera,
    Departamento,
    EstadoInscripcion,
    Inscripcion,
    PeriodoAcademico,
    Seccion,
    SeccionDocente,
)
from apps.usuarios.models import PerfilDocente, PerfilEstudiante, Roles, Usuarios
from .models import EntregaTarea, EstadoEntrega, Tarea


class EvaluacionesMejorasTests(TestCase):
    def setUp(self):
        self.rol_admin = Roles.objects.create(nombre='Administrador', codigo='admin', descripcion='Admin')
        self.rol_docente = Roles.objects.create(nombre='Docente', codigo='docente', descripcion='Docente')
        self.rol_estudiante = Roles.objects.create(nombre='Estudiante', codigo='estudiante', descripcion='Estudiante')

        self.carrera = Carrera.objects.create(codigo='ING', nombre_carrera='Ingeniería Civil')
        self.depto = Departamento.objects.create(codigo='DCC', nombre='Computación')
        self.periodo = PeriodoAcademico.objects.create(
            codigo='2026-2',
            fecha_inicio=date(2026, 8, 1),
            fecha_fin=date(2026, 12, 20),
            activo=True,
        )
        self.estado_insc = EstadoInscripcion.objects.create(codigo='INSCRITO')
        self.asig1 = Asignatura.objects.create(carrera=self.carrera, codigo='ISW101', nombre='Ingeniería de Software')
        self.asig2 = Asignatura.objects.create(carrera=self.carrera, codigo='BDD201', nombre='Bases de Datos')

        self.sec1 = Seccion.objects.create(asignatura=self.asig1, periodo_academico=self.periodo, numero_seccion=1)
        self.sec2 = Seccion.objects.create(asignatura=self.asig2, periodo_academico=self.periodo, numero_seccion=1)

        self.admin_user = Usuarios.objects.create(
            rut='1-9', nombres='Admin', apellidos='Sistema',
            correo_institucional='admin@inst.cl', password_hash='x', rol=self.rol_admin,
        )
        self.doc_user = Usuarios.objects.create(
            rut='2-7', nombres='María', apellidos='González',
            correo_institucional='doc@inst.cl', password_hash='x', rol=self.rol_docente,
        )
        self.docente = PerfilDocente.objects.create(usuario=self.doc_user, departamento=self.depto)
        SeccionDocente.objects.create(seccion=self.sec1, docente=self.docente, es_titular=True)
        SeccionDocente.objects.create(seccion=self.sec2, docente=self.docente, es_titular=True)

        self.est1_user = Usuarios.objects.create(
            rut='10.111.111-1', nombres='Ana', apellidos='Pérez',
            correo_institucional='ana@inst.cl', password_hash='x', rol=self.rol_estudiante,
        )
        self.est1 = PerfilEstudiante.objects.create(
            usuario=self.est1_user, carrera=self.carrera, nivel=3, anio_ingreso=2024,
        )
        self.est2_user = Usuarios.objects.create(
            rut='10.222.222-2', nombres='Luis', apellidos='Soto',
            correo_institucional='luis@inst.cl', password_hash='x', rol=self.rol_estudiante,
        )
        self.est2 = PerfilEstudiante.objects.create(
            usuario=self.est2_user, carrera=self.carrera, nivel=3, anio_ingreso=2024,
        )

        Inscripcion.objects.create(seccion=self.sec1, estudiante=self.est1, estado=self.estado_insc)
        Inscripcion.objects.create(seccion=self.sec1, estudiante=self.est2, estado=self.estado_insc)
        Inscripcion.objects.create(seccion=self.sec2, estudiante=self.est1, estado=self.estado_insc)

        now = timezone.now()
        self.tarea1 = Tarea.objects.create(
            seccion=self.sec1,
            titulo='Entrega Arquitectura',
            instrucciones='Subir informe PDF',
            fecha_apertura=now - timedelta(days=1),
            fecha_limite=now + timedelta(days=5),
            puntaje_maximo=Decimal('7.0'),
            es_visible=True,
        )
        self.tarea2 = Tarea.objects.create(
            seccion=self.sec2,
            titulo='Modelo Relacional',
            instrucciones='Diagrama ER',
            fecha_apertura=now - timedelta(days=1),
            fecha_limite=now + timedelta(days=7),
            puntaje_maximo=Decimal('7.0'),
            es_visible=True,
        )

        self.estado_calificada = EstadoEntrega.objects.create(codigo='CALIFICADA')
        self.entrega_est1_t1 = EntregaTarea.objects.create(
            tarea=self.tarea1,
            estudiante=self.est1,
            estado=self.estado_calificada,
            nota_final=Decimal('6.2'),
            observaciones_generales='Excelente trabajo',
            calificado_por=self.docente,
            calificado_en=now,
        )
        self.entrega_est1_t2 = EntregaTarea.objects.create(
            tarea=self.tarea2,
            estudiante=self.est1,
            estado=self.estado_calificada,
            nota_final=Decimal('5.4'),
            observaciones_generales='Buen modelo',
            calificado_por=self.docente,
            calificado_en=now,
        )

    def _client_for(self, user):
        client = APIClient()
        client.force_authenticate(user=user)
        return client

    def test_tarea_crud_edit_ocultar_anular_delete(self):
        doc_client = self._client_for(self.doc_user)
        est_client = self._client_for(self.est1_user)

        # Editar tarea
        resp = doc_client.patch(
            f'/api/v1/evaluaciones/tareas/{self.tarea1.id}/',
            {'titulo': 'Entrega Arquitectura v2'},
            format='json',
        )
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.data['datos']['titulo'], 'Entrega Arquitectura v2')

        # Estudiante no puede editar
        resp_est = est_client.patch(
            f'/api/v1/evaluaciones/tareas/{self.tarea1.id}/',
            {'titulo': 'Hack'},
            format='json',
        )
        self.assertEqual(resp_est.status_code, 403)

        # Ocultar tarea -> estudiante deja de verla
        resp_hide = doc_client.post(f'/api/v1/evaluaciones/tareas/{self.tarea1.id}/ocultar/', {}, format='json')
        self.assertEqual(resp_hide.status_code, 200)
        self.assertFalse(resp_hide.data['datos']['es_visible'])
        tareas_est = est_client.get(f'/api/v1/evaluaciones/tareas/?seccion={self.sec1.id}').data['datos']
        self.assertEqual(len(tareas_est), 0)

        # Mostrar nuevamente y luego anular
        doc_client.post(f'/api/v1/evaluaciones/tareas/{self.tarea1.id}/ocultar/', {'es_visible': True}, format='json')
        resp_anular = doc_client.post(
            f'/api/v1/evaluaciones/tareas/{self.tarea1.id}/anular/',
            {'anulada': True, 'motivo_anulacion': 'Evaluación reprogramada'},
            format='json',
        )
        self.assertEqual(resp_anular.status_code, 200)
        self.assertTrue(resp_anular.data['datos']['anulada'])
        self.assertEqual(resp_anular.data['datos']['estado_tarea'], 'ANULADA')

        # Entrega bloqueada en tarea anulada
        resp_submit = est_client.post(
            '/api/v1/evaluaciones/entregas/',
            {'tarea': self.tarea1.id, 'observaciones_generales': 'Intento', 'es_borrador': True},
            format='json',
        )
        self.assertEqual(resp_submit.status_code, 400)
        self.assertIn('anulada', resp_submit.data['mensaje'].lower())

        # Eliminar tarea
        resp_del = doc_client.delete(f'/api/v1/evaluaciones/tareas/{self.tarea2.id}/')
        self.assertEqual(resp_del.status_code, 200)
        self.assertFalse(Tarea.objects.filter(pk=self.tarea2.id).exists())

    def test_seguimiento_entregadas_y_no_entregadas(self):
        doc_client = self._client_for(self.doc_user)
        # En sec1 hay 2 estudiantes (est1 entregó, est2 NO entregó)
        resp_all = doc_client.get(f'/api/v1/evaluaciones/seguimiento-entregas/?seccion={self.sec1.id}')
        self.assertEqual(resp_all.status_code, 200)
        self.assertEqual(resp_all.data['resumen']['entregadas'], 1)
        self.assertEqual(resp_all.data['resumen']['no_entregadas'], 1)

        resp_no = doc_client.get(
            f'/api/v1/evaluaciones/seguimiento-entregas/?seccion={self.sec1.id}&estado_entrega=no_entregadas'
        )
        self.assertEqual(resp_no.status_code, 200)
        self.assertEqual(len(resp_no.data['datos']), 1)
        self.assertEqual(resp_no.data['datos'][0]['estudiante_nombre'], 'Luis Soto')
        self.assertFalse(resp_no.data['datos'][0]['entregada'])

        # Estudiante solo ve lo suyo
        est2_client = self._client_for(self.est2_user)
        resp_est2 = est2_client.get('/api/v1/evaluaciones/seguimiento-entregas/?estado_entrega=no_entregadas')
        self.assertEqual(resp_est2.status_code, 200)
        self.assertEqual(len(resp_est2.data['datos']), 1)
        self.assertEqual(resp_est2.data['datos'][0]['estudiante_id'], self.est2.id)

    def test_exportar_notas_csv_y_xlsx_estudiante_y_docente(self):
        # Estudiante exporta todas sus secciones en CSV
        est1_client = self._client_for(self.est1_user)
        resp_csv = est1_client.get('/api/v1/evaluaciones/exportar-notas/?formato=csv')
        self.assertEqual(resp_csv.status_code, 200)
        self.assertIn('text/csv', resp_csv['Content-Type'])
        csv_text = resp_csv.content.decode('utf-8-sig')
        self.assertIn('Entrega Arquitectura', csv_text)
        self.assertIn('Modelo Relacional', csv_text)
        self.assertIn('Ana Pérez', csv_text)
        self.assertNotIn('Luis Soto', csv_text)

        # Estudiante exporta sección específica en Excel (.xlsx)
        resp_xlsx = est1_client.get(f'/api/v1/evaluaciones/exportar-notas/?formato=xlsx&seccion={self.sec1.id}')
        self.assertEqual(resp_xlsx.status_code, 200)
        self.assertIn('spreadsheetml.sheet', resp_xlsx['Content-Type'])
        with zipfile.ZipFile(io.BytesIO(resp_xlsx.content)) as zf:
            names = zf.namelist()
            self.assertIn('xl/workbook.xml', names)
            self.assertIn('xl/worksheets/sheet1.xml', names)
            self.assertIn('xl/worksheets/sheet2.xml', names)
            sheet1 = zf.read('xl/worksheets/sheet1.xml').decode('utf-8')
            self.assertIn('Entrega Arquitectura', sheet1)
            self.assertNotIn('Modelo Relacional', sheet1)

        # Estudiante sin acceso a sec2 recibe 403
        est2_client = self._client_for(self.est2_user)
        resp_forbidden = est2_client.get(f'/api/v1/evaluaciones/exportar-notas/?formato=csv&seccion={self.sec2.id}')
        self.assertEqual(resp_forbidden.status_code, 403)

        # Docente exporta todas las notas de TODOS los alumnos en Excel
        doc_client = self._client_for(self.doc_user)
        resp_doc_xlsx = doc_client.get('/api/v1/evaluaciones/exportar-notas/?formato=xlsx')
        self.assertEqual(resp_doc_xlsx.status_code, 200)
        with zipfile.ZipFile(io.BytesIO(resp_doc_xlsx.content)) as zf:
            sheet1 = zf.read('xl/worksheets/sheet1.xml').decode('utf-8')
            self.assertIn('Ana Pérez', sheet1)
            self.assertIn('Luis Soto', sheet1)
            self.assertIn('No entregada', sheet1)
