import { useQuery } from '@tanstack/react-query'
import api from '../../services/api'
import { unwrapObject } from '../../lib/apiClient'
import { withMockFallback } from '../../lib/provisional'
import { useAuth } from '../../contexts/auth-context'

export function usePerfil() {
  const { user, isAuthenticated } = useAuth()
  return useQuery({
    queryKey: ['perfil', 'me'],
    enabled: isAuthenticated,
    queryFn: () =>
      withMockFallback(
        async () => unwrapObject((await api.get('usuarios/me/')).data),
        () => ({
          nombres: user?.nombres || 'Usuario',
          apellidos: user?.apellidos || 'de prueba',
          correo_institucional: user?.correo_institucional || 'usuario@universidad.cl',
          rut: user?.rut || '12.345.678-5',
          rol: user?.rol || { nombre: 'Estudiante', codigo: 'ESTUDIANTE' },
          activo: true,
        }),
      ),
  })
}
