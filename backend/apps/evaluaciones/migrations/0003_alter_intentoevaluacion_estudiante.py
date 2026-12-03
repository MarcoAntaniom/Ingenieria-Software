import django.db.models.deletion
from django.db import migrations, models


class Migration(migrations.Migration):
    """El intento de evaluación debe apuntar a `usuarios.Usuarios` y no a `auth.User`."""

    dependencies = [
        ('evaluaciones', '0002_evaluacion_intentoevaluacion'),
        ('usuarios', '0001_initial'),
    ]

    operations = [
        migrations.AlterField(
            model_name='intentoevaluacion',
            name='estudiante',
            field=models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, to='usuarios.usuarios', verbose_name='Estudiante'),
        ),
    ]
