# Arquitectura del Sistema — FieldOps Resilience

## 1. Visión General

**FieldOps Resilience** es una plataforma distribuida **Offline-First** diseñada para cuadrillas técnicas de inspección y mantenimiento de infraestructura crítica (subestaciones eléctricas, nodos de fibra óptica, estaciones hidráulicas y torres estructurales) que operan en entornos con conectividad intermitente, nula o ante caídas temporales del servidor central.

La solución sigue estrictamente el principio de **autonomía local primero**:
- La interfaz móvil y sus activos se empaquetan íntegramente dentro de la APK compilada (sin depender de Metro Bundler ni Expo Go).
- **SQLite local (`expo-sqlite`)** actúa como la **única fuente de verdad inmediata para la interfaz de usuario (Single Source of Truth local)**, garantizando lecturas instantáneas en modo avión o con el backend apagado.
- Las credenciales y el token JWT se resguardan cifrados en el llavero nativo del sistema operativo mediante **`expo-secure-store`** (Keystore en Android).
- Las operaciones de escritura realizadas sin conectividad al servidor se registran en una **cola transaccional persistente (`sync_queue`)** con claves de idempotencia (`X-Idempotency-Key`), diferenciando visualmente los registros **Confirmados por Servidor** de los **Pendientes de Sincronización**.

---

## 2. Diagrama de Arquitectura por Capas

```mermaid
flowchart TD
    subgraph Mobile["Cliente Móvil Android - React Native + TypeScript"]
        UI["Capa de Presentación: 7 Pantallas + React Navigation + Banners Estado"]
        APP["Capa de Aplicación: AuthContext + ConnectivityMonitor + SyncEngine"]
        REPO["Capa de Repositorios: AuthRepository + IncidentRepository + LogRepository"]
        LOCAL_DB[("Persistencia Local: SQLite expo-sqlite")]
        SECURE[("Almacenamiento Seguro: Android Keystore expo-secure-store")]
        HTTP["Cliente Remoto HTTP: Fetch + Timeout Finito 8s + Contratos Tipados"]
    end

    subgraph Server["Servicios Remotos - Node.js + Express + TypeScript"]
        API["API REST: /api/health, /api/auth, /api/incidents"]
        IDEM["Middleware de Seguridad JWT + Idempotencia + Resolución de Conflictos"]
        REMOTE_DB[("Base de Datos Remota: SQLite WAL Persistente")]
    end

    UI --> APP
    APP --> REPO
    REPO --> LOCAL_DB
    REPO --> SECURE
    REPO --> HTTP
    HTTP <-->|"HTTPS / JSON + Bearer JWT + X-Idempotency-Key"| API
    API --> IDEM
    IDEM --> REMOTE_DB
```

---

## 3. Separación de Responsabilidades en el Cliente Móvil

| Capa | Directorio en `mobile/src/` | Responsabilidad Técnica |
|------|-----------------------------|-------------------------|
| **Presentación** | `presentation/screens/`, `presentation/components/`, `presentation/navigation/` | Renderizado de las 7 pantallas, navegación autenticada/pública, indicadores visuales de conectividad, sellos de sincronización (`SYNCED` vs `PENDING`) y retroalimentación de degradación controlada. |
| **Lógica de Aplicación** | `application/context/`, `application/sync/` | Gestión del ciclo de vida de la sesión offline/online, sondeo dual de red (`NetInfo` + `/api/health`), ejecución automática o manual de la cola de sincronización (`SyncEngine`). |
| **Repositorios de Datos** | `data/repositories/` | Coordinación entre `LocalDatabase`, `SecureSessionStore` y `ApiClient`. Aplica lectura inmediata desde SQLite, actualización atómica sin corromper datos previos ante errores HTTP y encolado de mutaciones offline. |
| **Fuente Local** | `data/local/` | Inicialización del esquema SQLite local (`incidents`, `incident_logs`, `sync_queue`, `sync_meta`, `observability_logs`) y almacenamiento cifrado del token/sesión en `expo-secure-store`. |
| **Fuente Remota** | `data/remote/` | Contratos de comunicación tipados (`contracts.ts`), manejo de `AbortController` con tiempo de espera finito (`8000 ms`) y clasificación semántica de fallos (`OFFLINE`, `TIMEOUT`, `SERVER_UNAVAILABLE`, `UNAUTHORIZED`, `VALIDATION_ERROR`). |

---

## 4. Máquina de Estados de Conectividad Distribuida

Un dispositivo con Wi-Fi o datos móviles activos **no garantiza** que el backend remoto esté operativo. Por ello, `ConnectivityContext` distingue tres estados explícitos:

```mermaid
stateDiagram-v2
    [*] --> Verificando
    Verificando --> ONLINE: NetInfo activo y GET /api/health 200 OK
    Verificando --> BACKEND_UNAVAILABLE: NetInfo activo pero Timeout / Error 5xx / Conexion rechazada
    Verificando --> OFFLINE: Modo Avion / Sin interfaz de red activa

    ONLINE --> OFFLINE: Perdida de Wi-Fi o Datos
    ONLINE --> BACKEND_UNAVAILABLE: Caida del Backend (Prueba P09)
    OFFLINE --> Verificando: Cambio en interfaz de red
    BACKEND_UNAVAILABLE --> ONLINE: Backend restablecido (Prueba P10)
```

---

## 5. Modelo de Persistencia Local (SQLite) y Remota

```mermaid
erDiagram
    INCIDENTS ||--o{ INCIDENT_LOGS : "registra bitacora"
    INCIDENTS ||--o{ SYNC_QUEUE : "encola mutaciones"

    INCIDENTS {
        string id PK
        string code
        string title
        string description
        string site_name
        string category
        string severity
        string status
        string field_notes
        int verified_by_supervisor
        string audit_code
        int version
        string sync_status "synced | pending_create | pending_update"
        string updated_at
    }

    INCIDENT_LOGS {
        string id PK
        string incident_id FK
        string author_name
        string action_type
        string message
        string sync_status "synced | pending"
        string created_at
    }

    SYNC_QUEUE {
        string id PK
        string idempotency_key UK
        string entity_id
        string operation_type "CREATE_INCIDENT | UPDATE_INCIDENT | ADD_LOG"
        string payload_json
        string status "pending | syncing | failed"
        int attempts
        string last_error
        string created_at
    }

    OBSERVABILITY_LOGS {
        int id PK
        string level "INFO | WARN | ERROR"
        string category "AUTH | SYNC | LOCAL_DB | NETWORK"
        string message
        string created_at
    }
```

---

## 6. Flujo de Escritura Offline, Idempotencia y Degradación Controlada

```mermaid
sequenceDiagram
    participant U as Tecnico en Campo
    participant UI as Pantalla Movil
    participant R as IncidentRepository
    participant DB as SQLite Local
    participant API as Backend REST

    U->>UI: Guarda nueva incidencia o cambio de estado
    UI->>R: saveIncident(datos)
    alt Conectado y Backend Disponible
        R->>API: POST /api/incidents (X-Idempotency-Key)
        API-->>R: 201 Created (Confirmado v1)
        R->>DB: UPSERT incident (sync_status = synced)
        R-->>UI: Confirmado por el servidor central
    else Sin Internet o Backend Caido (P03 / P09)
        R->>DB: UPSERT incident (sync_status = pending)
        R->>DB: INSERT sync_queue (idempotency_key, payload)
        R-->>UI: Guardado localmente - PENDIENTE DE CONFIRMACION
    end

    Note over UI,API: Al recuperar red y disponibilidad del servidor (P07 / P10)
    R->>DB: Leer operaciones pendientes en orden FIFO
    R->>API: Reenviar con mismo X-Idempotency-Key
    API-->>R: 200/201 Confirmado (sin duplicar si hubo reintento)
    R->>DB: Marcar incident como synced y limpiar cola
    R->>DB: Actualizar last_sync_at (RF10)
```

### Operación con Confirmación Remota Estricta (RF11 / Prueba P06)
Además de las operaciones de campo soportadas por la cola offline, el sistema incluye la acción **"Emitir Certificación Oficial del Servidor"** (`POST /api/incidents/:id/verify`), que genera un código criptográfico de auditoría (`AUD-XXXXXXXX`) exclusivamente en el backend. Cuando se intenta ejecutar en modo avión (`P06`) o con el servidor detenido (`P09`), la aplicación rechaza la confirmación de forma controlada e informa al usuario que la certificación exige comunicación activa con el servidor central, sin simular jamás un éxito inexistente.
