import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    """La entrega de tarea debe apuntar al modelo propio `usuarios.Usuarios`
    (con el que se autentica la API) y no a `auth.User`."""

    dependencies = [
        ('academico', '0003_entregaacademica_tarea_anuncioacademico_entregatarea'),
        ('usuarios', '0001_initial'),
    ]

    operations = [
        migrations.AlterField(
            model_name='entregatarea',
            name='estudiante',
            field=models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to='usuarios.usuarios', verbose_name='Estudiante'),
        ),
    ]
