# FieldOps Resilience — Beyond The Browser

**Sistema móvil distribuido Offline-First para gestión de incidencias y operaciones técnicas de campo**

**Universidad Estatal Península de Santa Elena (UPSE)** · Asignatura: **Aplicaciones Distribuidas**
Ruta Tecnológica Seleccionada: **Ruta B — React Native (TypeScript + Expo SDK 58 + Compilación Nativa Android APK)**

---

## 1. Nombre y Descripción de la Aplicación

**FieldOps Resilience** es una aplicación móvil nativa para Android acompañada de su propio servicio backend RESTful, diseñada para cuadrillas de ingeniería y mantenimiento que inspeccionan infraestructura crítica (subestaciones eléctricas, enlaces troncales de fibra óptica, estaciones de bombeo hidráulico y torres de telecomunicaciones) en zonas sin cobertura celular o sujetas a interrupciones del servidor central.

La aplicación implementa autonomía **Offline-First de Nivel 3**:
- **Nivel 1 (Interfaz Offline):** Inicio en frío y navegación completa entre sus **7 pantallas** sin conexión a Internet ni dependencia de servidores de desarrollo (`Metro` / `Expo Go`).
- **Nivel 2 (Lectura Offline):** Consulta instantánea de órdenes, KPIs, filtros, búsqueda local y bitácoras técnicas almacenadas persistentemente en **SQLite (`expo-sqlite`)**.
- **Nivel 3 (Escritura Offline e Idempotencia):** Registro y actualización de órdenes y reportes técnicos sin conexión mediante una **cola transaccional persistente (`sync_queue`)**, sincronización automática/manual con cabeceras `X-Idempotency-Key`, fusión automática de conflictos de versión y **degradación controlada (`RF11`)** para operaciones que exigen certificación criptográfica inmediata del servidor central.

---

## 2. Integrantes del Equipo

| Nombre Completo | Rol en el Proyecto |
|-----------------|--------------------|
| **Said Pinto** | Arquitectura distribuida, Backend REST/SQLite, Idempotencia y Compilación Nativa Android |
| **Oscar Gonzabay** | Desarrollo Móvil React Native, Persistencia SQLite, SecureStore y Degradación Controlada |
| **Jean Stalin** | Motor de Sincronización Offline, Resolución de Conflictos y Protocolo de Supervivencia (P01–P10) |

---

## 3. Tecnologías Utilizadas y Justificación

| Componente | Tecnología Seleccionada | Justificación Técnica |
|------------|-------------------------|-----------------------|
| **Cliente Móvil (Ruta B)** | React Native `0.88` + Expo SDK `58` + TypeScript `6` (Prebuild Nativo) | Permite compilar una **APK Android Release 100% standalone** con el bundle JS y recursos empaquetados localmente (`RNF11`), aprovechando tipado estático estricto y módulos nativos modernos. |
| **Navegación** | React Navigation v7 (`native-stack` + `bottom-tabs`) | Gestión fluida y nativa de 7 pantallas conectadas con indicadores dinámicos de cola pendiente (`RF02`). |
| **Persistencia Local** | `expo-sqlite` (Motor SQLite nativo en modo WAL) | Garantiza almacenamiento relacional transaccional en disco para incidencias, bitácoras, cola FIFO de sincronización y logs de observabilidad (`RF05`, `RNF08`). |
| **Seguridad Local** | `expo-secure-store` (Android Keystore) | Resguarda cifrado el token JWT y metadatos de vigencia de sesión para arranque seguro sin conexión (`RF03`, `RF06`, `RNF07`). |
| **Detección de Red** | `@react-native-community/netinfo` + Sonda `/api/health` | Permite diferenciar la pérdida física de red del dispositivo (**Modo Avión — P03**) frente a la caída del backend manteniendo Internet activo (**Indisponibilidad remota — P09**). |
| **Backend Remoto** | Node.js `22` + Express + TypeScript + `node:sqlite` + JWT (`scrypt`) | API REST real con persistencia SQLite en disco, autenticación JWT con revocación efectiva de tokens (`RF12`), control de versiones e idempotencia (`RNF03`). |

### Portabilidad de la Solución (`RNF09`)
- **Android (Objetivo obligatorio compilado):** Totalmente soportado mediante APK nativa generada con Gradle.
- **iOS:** Soportado por la misma base de código (`expo-sqlite`, `expo-secure-store`, `NetInfo` y `React Navigation` son multiplataforma iOS/Android; requiere macOS + Xcode para compilación `.ipa`).
- **Web (Vista previa opcional):** `secureSession.ts` incorpora degradación controlada cuando `SecureStore` nativo no existe en navegador.

---

## 4. Estructura del Repositorio

```text
BEYOND-THE-BROWSER/
├── mobile/                      # Código fuente completo de la aplicación React Native
│   ├── src/
│   │   ├── presentation/        # 7 pantallas, banner de conectividad, tarjetas y navegación
│   │   ├── application/         # AppProvider: sesión offline, monitor dual de red y motor sync
│   │   └── data/                # SQLite local, SecureStore, cliente HTTP y repositorios
│   ├── plugins/                 # Plugin Expo para tráfico LAN local + HTTPS en Android
│   └── app.json                 # Configuración nativa Android (com.fieldops.resilience)
├── backend/                     # Servicio RESTful Node.js + TypeScript + SQLite persistente
│   └── src/
│       ├── routes/              # Endpoints /api/auth y /api/incidents
│       ├── scripts/             # Utilidad demo P08 (modificación directa en servidor)
│       ├── db.ts                # Esquema SQLite WAL y semilla inicial realista
│       ├── middleware.ts        # Autenticación JWT, revocación e idempotencia
│       └── test-api.ts          # Batería automatizada de pruebas de contrato API
├── scripts/
│   └── build-apk.ps1            # Script automatizado de compilación de APK Release con Gradle
├── docs/
│   ├── arquitectura.md          # Diagramas detallados de capas, estados, ER y secuencias
│   └── pruebas.md               # Guía paso a paso del protocolo de supervivencia P01–P10
├── .env.example                 # Plantilla de variables de entorno sin secretos expuestos
├── .gitignore
└── README.md
```

---

## 5. Requisitos e Instrucciones de Instalación

### Requisitos Previos
- **Node.js** `>= 22.5.0` (incluye módulo nativo `node:sqlite` para el backend).
- **Android SDK** (`ANDROID_HOME`) y **JDK** para compilación local con Gradle (o cuenta Expo para compilación en la nube con EAS).

### Paso 1: Instalar e iniciar el Backend
```powershell
cd backend
Copy-Item .env.example .env
npm install
npm test          # Ejecuta pruebas automatizadas de API, JWT, idempotencia y conflictos
npm run dev       # Inicia el servidor en http://0.0.0.0:3000 y muestra la IP LAN local
```

**Cuentas reales sembradas en SQLite del servidor:**
- Técnico de Campo: `tecnico@fieldops.ec` / `FieldOps2026!`
- Supervisor: `supervisor@fieldops.ec` / `Supervisor2026!`

### Paso 2: Instalar y verificar la Aplicación Móvil
```powershell
cd mobile
Copy-Item .env.example .env
npm install
npm run typecheck # Verifica tipado estático TypeScript sin errores
npx expo start    # Opcional solo durante desarrollo
```

---

## 6. Instrucciones de Compilación y Generación de la APK (`RF01`, `RNF11`)

La aplicación genera una **APK Release independiente** que empaqueta el código JavaScript compilado (Hermes bytecode) y los recursos gráficos dentro del instalador, ejecutándose en cualquier teléfono Android **sin requerir Expo Go, Metro Bundler ni conexión con la PC de desarrollo**.

### Opción A — Compilación Local Automatizada (Windows PowerShell + Gradle)
Desde la raíz del repositorio ejecute:
```powershell
.\scripts\build-apk.ps1
```
El script ejecuta automáticamente `npx expo prebuild --platform android`, configura `local.properties` con el Android SDK instalado, lanza `.\gradlew.bat assembleRelease` y deposita el instalador listo en:
```text
releases/fieldops-resilience-v1.0.0.apk
```

### Opción B — Compilación Manual paso a paso con Gradle
```powershell
cd mobile
npx expo prebuild --platform android
cd android
.\gradlew.bat assembleRelease
```
La APK firmada quedará disponible en `mobile/android/app/build/outputs/apk/release/app-release.apk`.

---

## 7. Configuración de los Servicios Remotos

1. Copie [`.env.example`](.env.example) a `backend/.env` y defina un `JWT_SECRET` propio (mínimo 32 caracteres).
2. Al iniciar `npm run dev` en `backend/`, el servidor escucha en `0.0.0.0:3000` e imprime en consola la dirección LAN Wi-Fi exacta de la estación de trabajo (ej. `http://192.168.1.15:3000/api`).
3. **Configuración sin reinstalar la APK:** Tanto en la **Pantalla de Login** como en **Perfil / Logs**, el usuario puede ingresar o actualizar dinámicamente la URL del backend (`http://<IP_LAN>:3000/api` en red local o `https://<dominio>/api` en despliegue público HTTPS) y verificar la sonda `/api/health` en tiempo real.

---

## 8. Arquitectura Implementada

```mermaid
flowchart TD
    A["Presentacion: 7 Pantallas + ConnectivityBanner + React Navigation"]
    B["Aplicacion: AppProvider + Monitor Dual NetInfo/Health + Motor Sync"]
    C["Repositorios: AuthRepository + IncidentRepository Offline-First"]
    D[("Fuente Local: SQLite expo-sqlite + Android Keystore SecureStore")]
    E["Fuente Remota: API REST Node.js/Express + SQLite WAL + JWT"]

    A --> B
    B --> C
    C --> D
    C <-->|"HTTP/HTTPS Timeout 8s + X-Idempotency-Key"| E
```

Consulte el detalle completo de capas, máquina de estados y diagramas de secuencia en [`docs/arquitectura.md`](docs/arquitectura.md).

---

## 9. Mecanismos de Persistencia Local (`RF05`, `RNF07`, `RNF08`)

1. **Base de datos relacional `fieldops_resilience_v1.db` (`expo-sqlite` en modo WAL):**
   - `incidents`: órdenes descargadas o creadas localmente, con columna `sync_status` (`synced` | `pending_create` | `pending_update`) y número de `version`.
   - `incident_logs`: historial técnico por incidencia (`synced` | `pending`).
   - `sync_queue`: cola FIFO persistente con `idempotency_key`, `operation_type`, `payload_json`, contador de `attempts` y `last_error`.
   - `app_meta`: almacena `last_sync_at` (`RF10`), `api_base_url` y `active_user_id`.
   - `observability_logs`: bitácora rotativa de hasta 200 eventos sanitizados (`RNF10`).
2. **Almacenamiento cifrado de credenciales (`expo-secure-store`):**
   - Guarda el JWT y fecha de expiración en el Keystore nativo de Android.
   - Al ejecutar **Cerrar Sesión (`RF12`)**, se revoca el `jti` en el servidor (si está disponible), se elimina la entrada de `SecureStore` y se ejecuta una transacción de limpieza sobre las tablas operativas de SQLite para impedir que otro usuario del dispositivo acceda a información previa.

---

## 10. Estrategia de Funcionamiento Offline y Degradación Controlada

- **Arranque sin conexión (`RF06` / `P04`):** `AppProvider` hidrata primero la sesión desde `SecureStore` y carga las incidencias desde SQLite antes de realizar cualquier sonda remota, logrando tiempos de arranque `< 200 ms` incluso en Modo Avión.
- **Escritura Offline con Cola FIFO (`Nivel 3`):** Si el usuario crea o edita una incidencia o agrega un reporte sin Internet o con el backend apagado, el registro se almacena en SQLite marcado explícitamente como **`LOCAL · PENDIENTE SYNC`** y se encola en `sync_queue`. Nunca se engaña al usuario reportando confirmación remota inexistente (`RF11`).
- **Operación Estrictamente Remota (`RF11` / `P06`):** La acción **"Emitir Certificación Remota del Servidor"** (`POST /api/incidents/:id/verify`) exige confirmación en tiempo real del servidor central para generar un sello criptográfico `AUD-XXXXXXXX`. Si se invoca sin red o con el backend detenido, muestra un aviso explícito de degradación controlada.

---

## 11. Manejo de Errores, Conflictos y Recuperación de Conectividad

- **Timeouts finitos (`RNF06`):** Todas las peticiones HTTP emplean `AbortController` (`8000 ms` en operaciones generales y `3500 ms` en sondas `/api/health`), evitando bloqueos o spinners infinitos.
- **Diferenciación Red vs Servidor (`RF08`):** El banner global distingue **Conectado al servidor** (verde), **Red activa · Servidor no disponible** (ámbar — Prueba `P09`) y **Sin conexión a Internet** (rojo — Prueba `P03`).
- **Auto-recuperación e Idempotencia (`RF09`, `P07`, `P10`):** Al detectar transición hacia `ONLINE`, el motor despacha automáticamente `sync_queue` enviando `X-Idempotency-Key`. Si un reintento envía una operación ya procesada, el backend responde `X-Idempotent-Replay: true` sin duplicar datos.
- **Resolución de conflictos:** Si una incidencia editada offline tenía `baseVersion < server.version`, el backend fusiona las notas de campo conservando ambas contribuciones y registra un evento `conflict_merged` en la bitácora.

---

## 12. Resultados del Protocolo de Pruebas de Supervivencia (`P01` – `P10`)

El procedimiento detallado paso a paso para reproducir cada prueba durante la evaluación y grabación del video se encuentra en [`docs/pruebas.md`](docs/pruebas.md).

- **Pruebas automatizadas de Backend (`cd backend && npm test`):** 7/7 verificaciones superadas (`/health`, login JWT, listado SQLite, creación con replay idempotente, fusión de conflicto de versión, certificación estricta y revocación de sesión en logout).
- **Utilidad para Prueba P08:** Ejecutando `npm run demo:server-edit` en `backend/` se modifica directamente una incidencia en el servidor para verificar su actualización inmediata en el teléfono móvil.

---

## 13. Limitaciones Conocidas y Funcionalidades Adicionales Implementadas

### Funcionalidades Adicionales (Sección 09)
- Escritura y edición de incidencias y bitácoras sin conexión (**Nivel 3**).
- Cola persistente FIFO de operaciones pendientes en SQLite (`sync_queue`).
- Sincronización automática al recuperar red/backend y sincronización manual (*Pull-to-refresh* / botón dedicado).
- Idempotencia extremo a extremo (`X-Idempotency-Key` + tabla `idempotency_keys`) y resolución automática de conflictos de versión.
- Centro de observabilidad local sanitizado integrado en la interfaz móvil (`RNF10`).

### Limitaciones Conocidas
- El primer inicio de sesión de un usuario nuevo en el dispositivo requiere conectividad con el backend para validar credenciales de forma segura y realizar la descarga inicial (conforme a `RF06`).
- El adjunto de fotografías binarias de alta resolución no está habilitado en esta versión para priorizar ligereza de sincronización en enlaces inestables.

---

## 14. Enlaces de Entrega Pública

- **Repositorio Público GitHub:** https://github.com/SaidJuniorProgrammer/BEYOND-THE-BROWSER
- **Descarga de APK Compilada (GitHub Releases v1.0.0):** https://github.com/SaidJuniorProgrammer/BEYOND-THE-BROWSER/releases/tag/v1.0.0
- **Guion de Defensa Técnica:** [`GUION_VIDEO.md`](GUION_VIDEO.md)
- **Video de Demostración y Defensa Técnica (5–8 min):** *(Agregar enlace público de YouTube / Drive tras grabar)*
