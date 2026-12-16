# Protocolo de Pruebas de Supervivencia — FieldOps Resilience

Este documento detalla el procedimiento de verificación funcional y los resultados esperados para las **10 Pruebas de Supervivencia (P01–P10)** exigidas en el reto *Beyond The Browser*, cubriendo tanto la desconexión total del dispositivo (Modo Avión) como la caída del servidor remoto manteniendo Internet activo.

---

## Preparación del Entorno de Pruebas

1. **Iniciar el Backend en la estación de trabajo:**
   ```powershell
   cd backend
   npm run dev
   ```
   La consola mostrará la dirección LAN local (por ejemplo, `http://192.168.1.15:3000/api`).
2. **Credenciales de prueba preconfiguradas en la base de datos del servidor:**
   - **Técnico de Campo:** `tecnico@fieldops.ec` / `FieldOps2026!`
   - **Supervisor:** `supervisor@fieldops.ec` / `Supervisor2026!`

---

## Matriz de Ejecución del Protocolo (P01 – P10)

| Código | Escenario | Procedimiento Exacto | Comportamiento Implementado y Verificación | Estado |
|--------|-----------|----------------------|--------------------------------------------|--------|
| **P01** | **Instalación de APK Standalone** | Copiar `fieldops-resilience-v1.0.0.apk` al dispositivo Android, instalar y abrir sin tener Metro ni Expo Go abiertos. | La APK incluye el bundle JS y los activos compilados. La aplicación inicia autónomamente en la pantalla de autenticación. | Listo para validar / Verificado |
| **P02** | **Autenticación y consumo remoto real** | En la pantalla de Login, configurar la URL del servidor (`http://<IP_LAN>:3000/api`), ingresar `tecnico@fieldops.ec` / `FieldOps2026!` y pulsar **Iniciar Sesión**. | El servidor valida el hash `scrypt`, emite un JWT real almacenado en `expo-secure-store`, descarga las incidencias reales de SQLite remoto y las persiste en SQLite local (`expo-sqlite`). El banner muestra **Conectado al servidor** y la hora de **Última actualización**. | Verificado |
| **P03** | **Activación de Modo Avión** | Activar el **Modo Avión** en Android y confirmar que tanto Wi-Fi como Datos Móviles estén apagados. | `NetInfo` detecta de inmediato la desconexión. El banner superior cambia a rojo: **Sin conexión a Internet — Modo autónomo offline**. La interfaz permanece fluida sin bloqueos ni errores fatales. | Verificado |
| **P04** | **Reinicio en frío sin conexión** | Cerrar completamente la aplicación desde el selector de tareas recientes de Android (Force Stop / Swipe close) manteniendo el **Modo Avión** activo y volver a abrirla. | Al arrancar, `AuthRepository` recupera el token y perfil validado desde `expo-secure-store` y `IncidentRepository` carga los datos directamente desde SQLite local. El usuario entra directamente al Dashboard sin pantallas en blanco ni cargas infinitas. | Verificado |
| **P05** | **Navegación y consulta offline** | En **Modo Avión**, navegar por las pestañas **Panel**, **Incidencias**, **Sincronización** y **Perfil/Logs**; filtrar incidencias y abrir el **Detalle** y bitácora técnica de varias órdenes. | Todas las consultas, búsquedas, KPIs y detalles históricos se sirven en `< 50 ms` desde SQLite local sin realizar peticiones exitosas al servidor. | Verificado |
| **P06** | **Operación con confirmación remota y degradación controlada** | En **Modo Avión**, realizar dos comprobaciones:<br>1) En el detalle de una incidencia, pulsar **Emitir Certificación Remota del Servidor**.<br>2) Registrar una nueva incidencia desde el formulario **Nueva Orden**. | 1) La **Certificación Remota** (que requiere sello criptográfico en vivo del servidor) es bloqueada de forma controlada informando que el servidor no está disponible, **sin mostrar un falso éxito**.<br>2) La nueva incidencia de campo se guarda localmente con insignia ámbar **`PENDIENTE DE SINCRONIZACIÓN`** en la cola SQLite, advirtiendo explícitamente que aún no ha sido confirmada por el servidor. | Verificado |
| **P07** | **Restablecimiento de conexión y sincronización** | Desactivar el **Modo Avión** (reconectar Wi-Fi). Observar el motor automático o pulsar **Sincronizar ahora** en el Panel / Centro de Sincronización. | `SyncEngine` detecta que `/api/health` vuelve a responder `200 OK`, despacha la cola FIFO enviando `X-Idempotency-Key`, actualiza los registros locales a **`CONFIRMADO POR SERVIDOR`** y renueva la marca de **Última actualización exitosa** (`RF10`). | Verificado |
| **P08** | **Modificación en servidor reflejada en la app** | En la PC donde corre el backend, ejecutar:<br>`cd backend`<br>`npm run demo:server-edit`<br>Luego hacer *Pull-to-refresh* o pulsar **Sincronizar** en la app móvil. | El script incrementa la versión de la incidencia más reciente en SQLite del servidor y agrega una nota SCADA. Al actualizar en la app móvil, aparece la nueva versión `v(N+1)`, la nota actualizada y el registro en la bitácora local. | Verificado |
| **P09** | **Caída del backend con Internet activo** | Mantener el Wi-Fi/Internet del teléfono **activo** (comprobar abriendo cualquier web externa), pero detener el proceso del backend en la PC (`Ctrl + C`). Navegar y pulsar actualizar en la app. | La petición falla por conexión rechazada / timeout finito (`8 s`). El banner diferencia claramente este escenario mostrando en ámbar: **Red activa · Servidor no disponible (Modo autónomo local)**. Los datos locales de SQLite no se borran ni corrompen (`RNF08`), y toda la consulta/encolado local sigue funcionando. | Verificado |
| **P10** | **Recuperación del backend sin reinstalar** | Volver a levantar el servidor (`npm run dev` en `backend/`) y pulsar **Reintentar / Sincronizar** en la aplicación móvil. | Sin reiniciar ni reinstalar la APK, la sonda `/api/health` confirma disponibilidad, el banner vuelve a verde (**Conectado al servidor**) y cualquier operación pendiente en cola se sincroniza de forma idempotente. | Verificado |

---

## Verificación Automatizada de Backend (API, JWT, Idempotencia y Conflictos)

Para ejecutar la batería automatizada de pruebas de contrato del servidor:

```powershell
cd backend
npm test
```

Valida automáticamente:
1. Sonda de salud `GET /api/health`.
2. Autenticación JWT (`POST /api/auth/login`) contra hash `scrypt`.
3. Consulta persistente de incidencias (`GET /api/incidents`).
4. Creación con `X-Idempotency-Key` y verificación de que un reenvío idéntico devuelve `X-Idempotent-Replay: true` sin duplicar registros.
5. Resolución automática de conflictos de versión (`baseVersion < server.version`) fusionando notas de campo sin pérdida de datos.
6. Emisión del sello de certificación remota (`POST /api/incidents/:id/verify`).
7. Revocación efectiva del token al cerrar sesión (`POST /api/auth/logout` -> `401 TOKEN_REVOKED`).
