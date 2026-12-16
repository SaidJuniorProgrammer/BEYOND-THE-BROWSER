# Guion Técnico del Video de Demostración y Defensa (5 a 8 Minutos)
## Reto: Beyond The Browser — FieldOps Resilience (Offline-First)

* **Universidad Estatal Península de Santa Elena (UPSE)**
* **Asignatura:** Aplicaciones Distribuidas
* **Ruta Tecnológica:** Ruta B — React Native (TypeScript + Expo SDK 58 + Prebuild Nativo Gradle)
* **Integrantes del Equipo:**
  1. **Said Pinto** (Integrante 1)
  2. **Oscar Gonzabay** (Integrante 2)
  3. **Jean Stalin** (Integrante 3)
* **Duración Total Estimada:** 6 minutos y 45 segundos *(dentro del rango obligatorio de 5 a 8 minutos)*.

---

## Preparación Rápida Antes de Grabar (Checklist de 1 minuto)

1. Tener el backend corriendo en una terminal visible de la PC:
   ```powershell
   cd C:\Users\said2\BEYOND-THE-BROWSER\backend
   npm run dev
   ```
2. Tener otra terminal PowerShell abierta en `C:\Users\said2\BEYOND-THE-BROWSER\backend` lista para ejecutar `npm run demo:server-edit` en la prueba **P08**.
3. Tener el celular Android (o emulador + proyección de pantalla con `scrcpy`) con la APK **`FieldOps Resilience`** ya instalada desde `fieldops-resilience-v1.0.0.apk`, en la pantalla de **Login** y conectado a la misma red Wi-Fi (`http://192.168.100.7:3000/api`).

---

## Estructura de Participación y Tiempos

| Minuto | Bloque de Defensa y Demostración | Integrante Responsable | Qué Mostrar en Pantalla (En Vivo) |
| :--- | :--- | :--- | :--- |
| **0:00 – 1:40** | 1. Propósito, Tecnología (Ruta B), Arquitectura y Persistencia Local | **Said Pinto** | `README.md` / diagrama en `docs/arquitectura.md`, código de `database.ts` + `secureSession.ts` y terminal del backend |
| **1:40 – 4:10** | 2. APK Standalone (P01), Login Real (P02), Modo Avión (P03), Reinicio en Frío (P04), Consulta Offline (P05) y Degradación Controlada / Cola Nivel 3 (P06) | **Oscar Gonzabay** | Teléfono Android real: abrir APK sin Metro/Expo Go, Login, activar Modo Avión, cerrar/abrir app, navegar, probar Certificación Remota y crear orden offline |
| **4:10 – 5:45** | 3. Recuperación y Sync Idempotente (P07), Cambio en Servidor (P08), Caída del Backend con Internet Activo (P09) y Recuperación (P10) | **Jean Stalin** | Desactivar Modo Avión, sincronizar cola, ejecutar `npm run demo:server-edit`, detener backend con `Ctrl+C` manteniendo Wi-Fi activo y volver a levantarlo |
| **5:45 – 6:45** | 4. Funcionalidades Adicionales (Nivel 3, Conflictos, Observabilidad), Dificultades Técnicas y Conclusiones | **Said Pinto & Equipo** | Pestaña **Perfil / Logs** (observabilidad y cierre de sesión RF12) y conclusión final |

---

## Guion Detallado Paso a Paso (Diálogos Exactos)

---

### Bloque 1 (0:00 – 1:40) | Propósito, Tecnología, Arquitectura y Persistencia — **Said Pinto**

* **En pantalla:** Mostrar el diagrama de arquitectura en `docs/arquitectura.md` (o `README.md`), pasar brevemente por la terminal donde corre `fieldops-backend` en el puerto `3000`, y mostrar en el editor `mobile/src/data/local/database.ts` y `secureSession.ts`.
* **Voz de Said Pinto:**
  > *"Saludos cordiales, ingeniero y compañeros. Somos el equipo integrado por Oscar Gonzabay, Jean Stalin y quien les habla, Said Pinto. Presentamos **FieldOps Resilience**, nuestra solución móvil distribuida para el reto **Beyond The Browser**.*
  >
  > *El propósito de la aplicación es gestionar órdenes de inspección e incidencias técnicas de infraestructura crítica —como subestaciones eléctricas, nodos de fibra óptica y estaciones de bombeo— donde los técnicos operan frecuentemente sin señal celular o ante interrupciones temporales del servidor central.*
  >
  > *Seleccionamos la **Ruta B — React Native con TypeScript y Expo SDK 58 bajo configuración nativa Prebuild y Gradle**, porque nos permite compilar una **APK Release completamente independiente** con el motor Hermes empaquetado localmente, sin depender jamás de Expo Go ni de un servidor de desarrollo.*
  >
  > *Arquitectónicamente separamos la solución en cinco capas claras: Presentación con 7 pantallas en React Navigation; Aplicación con `AppProvider` y un monitor dual de red; Repositorios Offline-First; Fuente Remota con timeouts finitos de 8 segundos mediante `AbortController` hacia nuestro backend REST en Node.js y SQLite; y Fuente Local en el dispositivo.*
  >
  > *Para la persistencia local empleamos dos mecanismos nativos complementarios: **`expo-sqlite` en modo transaccional WAL**, que actúa como única fuente de verdad inmediata para la interfaz almacenando incidencias, bitácoras, metadatos de sincronización, logs de observabilidad y una cola FIFO persistente; y **`expo-secure-store`**, que cifra el token JWT directamente en el Keystore nativo de Android para proteger la sesión."*

---

### Bloque 2 (1:40 – 4:10) | Pruebas P01 a P06: APK, Consumo Real, Modo Avión, Reinicio en Frío y Degradación — **Oscar Gonzabay**

* **En pantalla:** Pantalla del dispositivo Android en vivo.
  1. **(P01)** Mostrar el ícono de **FieldOps Resilience** instalado en Android y abrir la app (sin Metro ni cables de desarrollo).
  2. **(P02)** En Login, mostrar la URL `http://192.168.100.7:3000/api`, pulsar **Verificar disponibilidad (`/api/health`)**, autenticar con `tecnico@fieldops.ec` y mostrar el Panel Operativo con el banner verde **CONECTADO AL SERVIDOR** y la fecha/hora exacta de **Última actualización**.
  3. **(P03)** Deslizar la barra de Android, activar **Modo Avión** (Wi-Fi y datos apagados). Mostrar cómo el banner cambia inmediatamente a rojo: **SIN CONEXIÓN A INTERNET (OFFLINE)**.
  4. **(P04)** Cerrar por completo la aplicación desde las aplicaciones recientes de Android (swipe close) manteniendo el Modo Avión activo, y volver a abrirla desde el ícono.
  5. **(P05)** Navegar fluidamente entre **Panel**, **Incidencias**, buscar/filtrar y entrar al **Detalle de Incidencia** con su bitácora técnica.
  6. **(P06)** Dentro del detalle, pulsar el botón morado **Emitir Certificación Remota del Servidor** (mostrar el aviso rojo de degradación controlada RF11). Luego pulsar **+ Nueva Orden**, llenar una incidencia rápida (ej. *"Falla en relé diferencial"* en *"Subestación Sur"*) y guardarla offline mostrando su insignia ámbar **`LOCAL · PENDIENTE CREAR`** y la pestaña **Cola Sync (1)**.

* **Voz de Oscar Gonzabay:**
  > *"Gracias, Said. Aquí en nuestro dispositivo Android tenemos instalada directamente la APK Release compilada con Gradle, cumpliendo la **prueba P01** de independencia total del entorno de desarrollo.*
  >
  > *Para la **prueba P02**, verificamos la sonda `/api/health` contra nuestro backend e iniciamos sesión. El servidor valida nuestras credenciales, entrega un JWT que se guarda cifrado en Android Keystore y descarga las órdenes reales hacia SQLite local. En la parte superior vemos el estado **Conectado al servidor** junto con la marca exacta de última actualización exitosa.*
  >
  > *Ahora ejecutamos la **prueba P03**: activamos el **Modo Avión** deshabilitando Wi-Fi y datos móviles. De inmediato, la aplicación detecta la pérdida de red mediante `NetInfo` y actualiza el banner superior a rojo sin bloquear la interfaz.*
  >
  > *Para demostrar la **prueba P04**, cerramos completamente la aplicación desde el administrador de tareas de Android manteniendo el Modo Avión y la volvemos a iniciar en frío. Como observan, la aplicación restaura la sesión válida desde `SecureStore` y carga toda su interfaz en milisegundos desde SQLite sin pantallas en blanco ni esperas infinitas.*
  >
  > *Cumpliendo la **prueba P05**, navegamos sin Internet por las distintas pantallas, filtramos el listado local y consultamos el detalle completo y la bitácora histórica de cada orden.*
  >
  > *Ahora validamos la **prueba P06 y la degradación controlada**: si intentamos ejecutar la **Certificación Oficial del Servidor** —una operación que exige un sello criptográfico en vivo del backend— la aplicación rechaza controladamente la acción informando que no hay confirmación remota, sin fingir un éxito falso. En cambio, para el trabajo operativo de campo implementamos autonomía de **Nivel 3**: creamos una nueva incidencia en Modo Avión y el sistema la persiste en SQLite marcándola explícitamente en ámbar como **`LOCAL · PENDIENTE CREAR`**, encolándola con su propia clave UUID de idempotencia en la pestaña **Cola Sync**."*

---

### Bloque 3 (4:10 – 5:45) | Pruebas P07 a P10: Sincronización, Cambio en Servidor y Caída del Backend con Internet Activo — **Jean Stalin**

* **En pantalla:**
  1. **(P07)** Desactivar el **Modo Avión** en el teléfono (reconectar Wi-Fi). Mostrar cómo el banner vuelve a verde **CONECTADO AL SERVIDOR**, la cola pasa de `1` a `0`, la orden cambia de `LOCAL` a `INC-2026-006` con sello verde **`CONFIRMADO v1`** y se actualiza la hora de sincronización.
  2. **(P08)** En la PC, ejecutar en la segunda terminal: `npm run demo:server-edit`. En el celular hacer *pull-to-refresh* o pulsar **Actualizar** y abrir la incidencia modificada mostrando `v2` y la nota `SCADA Centro Control`.
  3. **(P09)** Manteniendo el Wi-Fi del celular encendido, ir a la primera terminal de la PC y detener el backend con **`Ctrl + C`**. En el teléfono pulsar **Reintentar / Actualizar** o ir a **Cola Sync**: mostrar que `NetInfo` dice **`ACTIVA (Wi-Fi / Datos)`**, pero el backend marca **`FUERA DE SERVICIO / TIMEOUT`** y el banner superior cambia a ámbar: **`RED ACTIVA · SERVIDOR NO DISPONIBLE`**, conservando intactos todos los datos locales.
  4. **(P10)** En la terminal de la PC volver a ejecutar `npm run dev`. Pulsar **Reintentar** en la app móvil y mostrar que recupera el estado verde **CONECTADO AL SERVIDOR** sin reinstalar ni reiniciar la aplicación.

* **Voz de Jean Stalin:**
  > *"Continuando con la **prueba P07**, desactivamos el Modo Avión para restablecer la red. El motor de sincronización detecta automáticamente que el backend vuelve a estar disponible, despacha la cola FIFO enviando la cabecera `X-Idempotency-Key`, y la incidencia creada offline pasa a estado **`CONFIRMADO v1`** con su código oficial asignado por el servidor y la nueva fecha de actualización.*
  >
  > *Para la **prueba P08**, modificamos directamente un registro en la base de datos del servidor ejecutando nuestro script SCADA en el backend. Al deslizar para actualizar en el dispositivo móvil, vemos cómo la incidencia sube inmediatamente a **versión v2** e incorpora la nota remota en nuestro almacenamiento SQLite local.*
  >
  > *Un principio clave en sistemas distribuidos es que **tener Internet no significa que el servidor esté disponible**. Para demostrar la **prueba P09**, mantenemos el Wi-Fi y el acceso a Internet activos en el teléfono, pero detenemos por completo nuestro backend en el servidor. Al consultar en la app, el cliente respeta su timeout finito y diferencia claramente este escenario mostrando el banner ámbar: **`RED ACTIVA · SERVIDOR NO DISPONIBLE`**. En la pantalla de diagnóstico vemos que la interfaz física de red sigue activa mientras `/api/health` reporta caída del servicio, manteniendo intacta toda la lectura y operación local sin corromper datos.*
  >
  > *Finalmente, para la **prueba P10**, volvemos a levantar el backend y pulsamos **Reintentar**; la aplicación recupera de inmediato la comunicación en línea sin necesidad de reinstalarse ni perder el estado del usuario."*

---

### Bloque 4 (5:45 – 6:45) | Funcionalidades Adicionales, Dificultades y Conclusiones — **Said Pinto (cierre del equipo)**

* **En pantalla:** Abrir la séptima pantalla **Perfil / Logs** en el teléfono, mostrar los registros de **Observabilidad Local** filtrando por `SYNC` y `NETWORK`, y finalmente pulsar **Cerrar Sesión e Invalidar Datos Locales (RF12)** regresando al Login.
* **Voz de Said Pinto:**
  > *"Para cerrar nuestra defensa, en la pantalla de **Perfil y Observabilidad** mostramos la bitácora local almacenada en SQLite que registra consultas locales, transiciones de red, bloqueos por degradación controlada y sincronizaciones, sanitizando por completo tokens y credenciales.*
  >
  > *Además de todos los requisitos obligatorios, implementamos los desafíos adicionales de **escritura offline con cola persistente**, **idempotencia extremo a extremo** para evitar duplicados ante reintentos en redes inestables, y **resolución automática de conflictos de versión** en el servidor.*
  >
  > *Entre las principales dificultades técnicas superadas durante la compilación nativa en Windows destacamos dos: primero, el límite de 260 caracteres de Ninja y CMake al compilar los módulos C++ de la Nueva Arquitectura de React Native, que resolvimos configurando `CMAKE_OBJECT_PATH_MAX=240` en Gradle para abreviar los directorios de objetos con hashes MD5; y segundo, la política de tráfico de Android 9 en adelante, que configuramos mediante un plugin propio de Expo junto con la edición dinámica del endpoint desde la interfaz.*
  >
  > *Finalmente, demostramos el **cierre de sesión seguro**: al finalizar sesión, el token se revoca en el backend, se elimina del Keystore seguro y se limpian las tablas operativas de SQLite para proteger la privacidad entre distintos operadores del dispositivo.*
  >
  > *Con esto comprobamos que una verdadera aplicación distribuida sigue siendo confiable y útil incluso cuando la red o los servicios remotos dejan de responder. Muchas gracias."*
