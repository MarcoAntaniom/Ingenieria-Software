# React + Vite

## Campus Virtual LMS

### Ejecutar el frontend

Desde esta carpeta, instala las dependencias con `npm install` y ejecuta `npm run dev`.
En desarrollo, las peticiones `/api/v1/` usan el proxy de Vite hacia Django en
`http://127.0.0.1:8000`.
Para producción con otro origen, define `VITE_API_URL` en `.env.local`, incluyendo
el prefijo `/api/v1/`.

### Integración con la API

- `POST usuarios/login/` recibe `correo_institucional` y `password`.
- La respuesta incluye `access`, `refresh` y `usuario`, envueltos en `datos`.
- `POST usuarios/refresh/` recibe `refresh` y devuelve `access`; puede devolver un nuevo `refresh`.
- `GET usuarios/me/` devuelve el perfil autenticado.
- Los endpoints protegidos usan el token de acceso en la cabecera `Authorization: Bearer`.

El frontend renueva el acceso al cargar y ante respuestas `401`, vuelve a consultar el
perfil autenticado y obtiene las colecciones paginadas de la API. El token de acceso se
mantiene en memoria y el token de renovación en `sessionStorage`. El cierre de sesión
elimina las credenciales locales; el backend no tiene un endpoint de revocación.

### Datos disponibles y rutas pendientes

El backend Django está en `../backend`. El panel consulta las inscripciones en
`academico/inscripciones/`; el portal docente usa `academico/secciones-docentes/`;
el panel administrador usa `usuarios/read/`, `academico/periodos-academicos/`,
`academico/carreras/`, `academico/asignaturas/` y `academico/secciones/`.
Las tareas solo se pueden crear mediante `evaluaciones/create/`; no existe una
ruta de lectura de tareas o entregas.

El backend actual no monta las rutas de comunicación ni notificaciones y no
ofrece endpoints para calendario, materiales, syllabus, notas, progreso o
preferencias. Esas vistas muestran el estado de disponibilidad de la API en
lugar de presentar datos de demostración.

Las rutas protegidas del frontend solo controlan la navegación: cada endpoint del
backend debe autenticar al usuario y verificar en el servidor su rol, matrícula y
permisos sobre cada curso, entrega y archivo. Las listas de inscripciones y secciones
docentes limitan los resultados a los registros propios, salvo para administradores.
El refresh token se mantiene en
`sessionStorage` durante esta integración con JWT; para producción, lo preferible es
una cookie `HttpOnly`, `Secure` y `SameSite` con protección CSRF adecuada.

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.
