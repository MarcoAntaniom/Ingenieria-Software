from django.urls import path
from .views import (
    TareaView,
    TareaDetailView,
    TareaOcultarView,
    TareaAnularView,
    RubricaListCreateView,
    EntregaEvaluacionListCreateView,
    ConfirmarEntregaDefinitivaView,
    MarcarEnRevisionEntregaView,
    ReabrirEntregaView,
    CalificarEntregaView,
    SeguimientoEntregasView,
    ExportarNotasView,
)

urlpatterns = [
    path('create/', view=TareaView.as_view(), name='create'),
    path('tareas/', view=TareaView.as_view(), name='tareas_list_create'),
    path('tareas/<int:pk>/', view=TareaDetailView.as_view(), name='tareas_detail'),
    path('tareas/<int:pk>/ocultar/', view=TareaOcultarView.as_view(), name='tareas_ocultar'),
    path('tareas/<int:pk>/anular/', view=TareaAnularView.as_view(), name='tareas_anular'),
    path('rubricas/', view=RubricaListCreateView.as_view(), name='rubricas_list_create'),
    path('entregas/', view=EntregaEvaluacionListCreateView.as_view(), name='entregas_list_create'),
    path('entregas/<int:pk>/confirmar-envio/', view=ConfirmarEntregaDefinitivaView.as_view(), name='entregas_confirmar_envio'),
    path('entregas/<int:pk>/en-revision/', view=MarcarEnRevisionEntregaView.as_view(), name='entregas_en_revision'),
    path('entregas/<int:pk>/reabrir/', view=ReabrirEntregaView.as_view(), name='entregas_reabrir'),
    path('entregas/<int:pk>/calificar/', view=CalificarEntregaView.as_view(), name='entregas_calificar'),
    path('seguimiento-entregas/', view=SeguimientoEntregasView.as_view(), name='seguimiento_entregas'),
    path('exportar-notas/', view=ExportarNotasView.as_view(), name='exportar_notas'),
]
