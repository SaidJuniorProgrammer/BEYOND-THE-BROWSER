import * as Crypto from 'expo-crypto';
import {
  getLocalDb,
  getMetaValue,
  recordObservabilityLog,
  setMetaValue,
} from '../local/database';
import { apiClient, RemoteApiError } from '../remote/apiClient';
import {
  CreateIncidentInput,
  IncidentCategory,
  IncidentDto,
  IncidentLogAction,
  IncidentLogDto,
  IncidentSeverity,
  IncidentStatus,
  LocalIncident,
  LocalIncidentLog,
  SyncOperationType,
  SyncQueueItem,
  SyncRecordStatus,
  UpdateIncidentInput,
  UserProfile,
} from '../remote/contracts';

const LAST_SYNC_META_KEY = 'last_sync_at';

interface IncidentRow {
  id: string;
  code: string;
  title: string;
  description: string;
  site_name: string;
  category: string;
  severity: string;
  status: string;
  field_notes: string;
  assigned_to_name: string;
  verified_by_supervisor: number;
  verified_at: string | null;
  audit_code: string | null;
  version: number;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
  sync_status: string;
}

interface IncidentLogRow {
  id: string;
  incident_id: string;
  author_name: string;
  action_type: string;
  message: string;
  created_at: string;
  sync_status: string;
}

interface SyncQueueRow {
  id: string;
  idempotency_key: string;
  entity_id: string;
  operation_type: string;
  payload_json: string;
  status: string;
  attempts: number;
  last_error: string | null;
  created_at: string;
}

function mapRowToLocalIncident(row: IncidentRow): LocalIncident {
  return {
    id: row.id,
    code: row.code,
    title: row.title,
    description: row.description,
    siteName: row.site_name,
    category: row.category as IncidentCategory,
    severity: row.severity as IncidentSeverity,
    status: row.status as IncidentStatus,
    fieldNotes: row.field_notes,
    assignedToName: row.assigned_to_name,
    verifiedBySupervisor: row.verified_by_supervisor === 1,
    verifiedAt: row.verified_at,
    auditCode: row.audit_code,
    version: row.version,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    syncStatus: row.sync_status as SyncRecordStatus,
  };
}

function mapRowToLocalLog(row: IncidentLogRow): LocalIncidentLog {
  return {
    id: row.id,
    incidentId: row.incident_id,
    authorName: row.author_name,
    actionType: row.action_type as IncidentLogAction,
    message: row.message,
    createdAt: row.created_at,
    syncStatus: row.sync_status === 'pending' ? 'pending' : 'synced',
  };
}

function mapRowToQueueItem(row: SyncQueueRow): SyncQueueItem {
  return {
    id: row.id,
    idempotencyKey: row.idempotency_key,
    entityId: row.entity_id,
    operationType: row.operation_type as SyncOperationType,
    payloadJson: row.payload_json,
    status: row.status as SyncQueueItem['status'],
    attempts: row.attempts,
    lastError: row.last_error,
    createdAt: row.created_at,
  };
}

async function upsertIncidentInDb(
  dto: IncidentDto,
  syncStatus: SyncRecordStatus
): Promise<void> {
  const db = await getLocalDb();
  await db.runAsync(
    `INSERT INTO incidents (
      id, code, title, description, site_name, category, severity, status,
      field_notes, assigned_to_name, verified_by_supervisor, verified_at, audit_code,
      version, created_by, updated_by, created_at, updated_at, sync_status
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      code = excluded.code,
      title = excluded.title,
      description = excluded.description,
      site_name = excluded.site_name,
      category = excluded.category,
      severity = excluded.severity,
      status = excluded.status,
      field_notes = excluded.field_notes,
      assigned_to_name = excluded.assigned_to_name,
      verified_by_supervisor = excluded.verified_by_supervisor,
      verified_at = excluded.verified_at,
      audit_code = excluded.audit_code,
      version = excluded.version,
      created_by = excluded.created_by,
      updated_by = excluded.updated_by,
      created_at = excluded.created_at,
      updated_at = excluded.updated_at,
      sync_status = excluded.sync_status`,
    [
      dto.id,
      dto.code,
      dto.title,
      dto.description,
      dto.siteName,
      dto.category,
      dto.severity,
      dto.status,
      dto.fieldNotes,
      dto.assignedToName,
      dto.verifiedBySupervisor ? 1 : 0,
      dto.verifiedAt,
      dto.auditCode,
      dto.version,
      dto.createdBy,
      dto.updatedBy,
      dto.createdAt,
      dto.updatedAt,
      syncStatus,
    ]
  );
}

async function upsertLogsInDb(
  logs: IncidentLogDto[],
  syncStatus: 'synced' | 'pending'
): Promise<void> {
  const db = await getLocalDb();
  for (const log of logs) {
    await db.runAsync(
      `INSERT INTO incident_logs (id, incident_id, author_name, action_type, message, created_at, sync_status)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         author_name = excluded.author_name,
         action_type = excluded.action_type,
         message = excluded.message,
         created_at = excluded.created_at,
         sync_status = excluded.sync_status`,
      [
        log.id,
        log.incidentId,
        log.authorName,
        log.actionType,
        log.message,
        log.createdAt,
        syncStatus,
      ]
    );
  }
}

async function enqueueMutation(
  entityId: string,
  operationType: SyncOperationType,
  payload: unknown,
  idempotencyKey?: string
): Promise<SyncQueueItem> {
  const db = await getLocalDb();
  const id = Crypto.randomUUID();
  const idemKey = idempotencyKey ?? Crypto.randomUUID();
  const now = new Date().toISOString();
  const payloadJson = JSON.stringify(payload);

  await db.runAsync(
    `INSERT INTO sync_queue (
      id, idempotency_key, entity_id, operation_type, payload_json, status, attempts, last_error, created_at
    ) VALUES (?, ?, ?, ?, ?, 'pending', 0, NULL, ?)`,
    [id, idemKey, entityId, operationType, payloadJson, now]
  );

  return {
    id,
    idempotencyKey: idemKey,
    entityId,
    operationType,
    payloadJson,
    status: 'pending',
    attempts: 0,
    lastError: null,
    createdAt: now,
  };
}

export interface MutationOutcome {
  mode: 'CONFIRMED_REMOTE' | 'QUEUED_OFFLINE';
  incident: LocalIncident;
  conflictResolved?: boolean;
  notice: string;
}

export interface SyncSummary {
  remoteReachable: boolean;
  pushedCount: number;
  failedCount: number;
  conflictsResolved: number;
  lastSyncAt: string | null;
  errorMessage?: string;
}

export const incidentRepository = {
  async getLastSyncTimestamp(): Promise<string | null> {
    return getMetaValue(LAST_SYNC_META_KEY);
  },

  async listLocalIncidents(): Promise<LocalIncident[]> {
    const db = await getLocalDb();
    const rows = await db.getAllAsync<IncidentRow>(
      'SELECT * FROM incidents ORDER BY updated_at DESC'
    );
    await recordObservabilityLog(
      'INFO',
      'LOCAL_DB',
      `Consulta local SQLite completada (${rows.length} incidencias recuperadas).`
    );
    return rows.map(mapRowToLocalIncident);
  },

  async getLocalIncidentDetail(incidentId: string): Promise<{
    incident: LocalIncident | null;
    logs: LocalIncidentLog[];
  }> {
    const db = await getLocalDb();
    const row = await db.getFirstAsync<IncidentRow>(
      'SELECT * FROM incidents WHERE id = ?',
      [incidentId]
    );
    if (!row) {
      return { incident: null, logs: [] };
    }
    const logRows = await db.getAllAsync<IncidentLogRow>(
      'SELECT * FROM incident_logs WHERE incident_id = ? ORDER BY created_at DESC',
      [incidentId]
    );
    return {
      incident: mapRowToLocalIncident(row),
      logs: logRows.map(mapRowToLocalLog),
    };
  },

  async listSyncQueue(): Promise<SyncQueueItem[]> {
    const db = await getLocalDb();
    const rows = await db.getAllAsync<SyncQueueRow>(
      'SELECT * FROM sync_queue ORDER BY created_at ASC'
    );
    return rows.map(mapRowToQueueItem);
  },

  async discardQueueItem(queueId: string): Promise<void> {
    const db = await getLocalDb();
    await db.runAsync('DELETE FROM sync_queue WHERE id = ?', [queueId]);
    await recordObservabilityLog(
      'WARN',
      'SYNC',
      `Operación en cola ${queueId.slice(0, 8)} descartada manualmente por el usuario.`
    );
  },

  async flushSyncQueue(
    baseUrl: string,
    token: string
  ): Promise<{ pushedCount: number; failedCount: number; conflictsResolved: number }> {
    const db = await getLocalDb();
    const queue = await this.listSyncQueue();
    let pushedCount = 0;
    let failedCount = 0;
    let conflictsResolved = 0;

    for (const item of queue) {
      try {
        const payload = JSON.parse(item.payloadJson);
        if (item.operationType === 'CREATE_INCIDENT') {
          const res = await apiClient.createIncident(
            baseUrl,
            token,
            payload,
            item.idempotencyKey
          );
          await upsertIncidentInDb(res.incident, 'synced');
          await db.runAsync(
            "DELETE FROM incident_logs WHERE incident_id = ? AND sync_status = 'pending'",
            [item.entityId]
          );
          await upsertLogsInDb(res.logs, 'synced');
        } else if (item.operationType === 'UPDATE_INCIDENT') {
          const res = await apiClient.updateIncident(
            baseUrl,
            token,
            item.entityId,
            payload,
            item.idempotencyKey
          );
          if (res.conflictResolved) {
            conflictsResolved += 1;
          }
          await upsertIncidentInDb(res.incident, 'synced');
          await upsertLogsInDb(res.logs, 'synced');
        } else if (item.operationType === 'ADD_LOG') {
          const res = await apiClient.addIncidentLog(
            baseUrl,
            token,
            item.entityId,
            payload,
            item.idempotencyKey
          );
          await upsertIncidentInDb(res.incident, 'synced');
          await upsertLogsInDb(res.logs, 'synced');
        }

        await db.runAsync('DELETE FROM sync_queue WHERE id = ?', [item.id]);
        pushedCount += 1;
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Error desconocido de sincronización';
        if (err instanceof RemoteApiError && err.isTransientConnectivityFailure) {
          await db.runAsync(
            `UPDATE sync_queue
             SET status = 'pending', attempts = attempts + 1, last_error = ?
             WHERE id = ?`,
            [message, item.id]
          );
          await recordObservabilityLog(
            'WARN',
            'SYNC',
            `Cola pausada por indisponibilidad remota (${err.kind}): ${message}`
          );
          // Stop FIFO flush to preserve ordering until connectivity recovers
          throw err;
        }

        if (err instanceof RemoteApiError && err.kind === 'UNAUTHORIZED') {
          throw err;
        }

        failedCount += 1;
        await db.runAsync(
          `UPDATE sync_queue
           SET status = 'failed', attempts = attempts + 1, last_error = ?
           WHERE id = ?`,
          [message, item.id]
        );
        await recordObservabilityLog(
          'ERROR',
          'SYNC',
          `Error no transitorio al sincronizar operación ${item.operationType}: ${message}`
        );
      }
    }

    return { pushedCount, failedCount, conflictsResolved };
  },

  /**
   * RF09, RF10, RNF08: Sincroniza primero la cola pendiente y luego descarga el estado
   * confirmado del servidor de forma atómica sin corromper ni perder datos locales.
   */
  async synchronizeWithServer(baseUrl: string, token: string): Promise<SyncSummary> {
    try {
      const flushResult = await this.flushSyncQueue(baseUrl, token);
      const snapshot = await apiClient.fetchIncidentsSnapshot(baseUrl, token);

      const db = await getLocalDb();
      const pendingEntityRows = await db.getAllAsync<{ entity_id: string }>(
        'SELECT DISTINCT entity_id FROM sync_queue'
      );
      const pendingEntityIds = new Set(pendingEntityRows.map((r) => r.entity_id));

      await db.withTransactionAsync(async () => {
        for (const remoteItem of snapshot.items) {
          // Never overwrite an entity that still has unsynced local mutations (RNF08)
          if (pendingEntityIds.has(remoteItem.id)) {
            continue;
          }
          await upsertIncidentInDb(remoteItem, 'synced');
        }

        for (const remoteLog of snapshot.logs) {
          await upsertLogsInDb([remoteLog], 'synced');
        }
      });

      const syncTime = snapshot.serverTimestamp || new Date().toISOString();
      await setMetaValue(LAST_SYNC_META_KEY, syncTime);

      await recordObservabilityLog(
        'INFO',
        'SYNC',
        `Sincronización exitosa: ${snapshot.items.length} órdenes actualizadas, ${flushResult.pushedCount} mutaciones enviadas.`
      );

      return {
        remoteReachable: true,
        pushedCount: flushResult.pushedCount,
        failedCount: flushResult.failedCount,
        conflictsResolved: flushResult.conflictsResolved,
        lastSyncAt: syncTime,
      };
    } catch (err: unknown) {
      if (err instanceof RemoteApiError && err.kind === 'UNAUTHORIZED') {
        throw err;
      }
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo completar la sincronización con el servidor.';
      await recordObservabilityLog('WARN', 'NETWORK', `Sincronización diferida: ${msg}`);
      return {
        remoteReachable: false,
        pushedCount: 0,
        failedCount: 0,
        conflictsResolved: 0,
        lastSyncAt: await this.getLastSyncTimestamp(),
        errorMessage: msg,
      };
    }
  },

  async createIncidentOfflineFirst(
    baseUrl: string,
    token: string,
    user: UserProfile,
    input: CreateIncidentInput,
    preferRemoteNow: boolean
  ): Promise<MutationOutcome> {
    const id = Crypto.randomUUID();
    const idempotencyKey = Crypto.randomUUID();
    const now = new Date().toISOString();
    const payload = {
      ...input,
      id,
      assignedToName: user.fullName,
    };

    if (preferRemoteNow) {
      try {
        const res = await apiClient.createIncident(baseUrl, token, payload, idempotencyKey);
        await upsertIncidentInDb(res.incident, 'synced');
        await upsertLogsInDb(res.logs, 'synced');
        await setMetaValue(LAST_SYNC_META_KEY, res.serverTimestamp);
        await recordObservabilityLog(
          'INFO',
          'SYNC',
          `Nueva incidencia ${res.incident.code} creada y confirmada en servidor.`
        );
        return {
          mode: 'CONFIRMED_REMOTE',
          incident: { ...res.incident, syncStatus: 'synced' },
          notice: `Incidencia ${res.incident.code} confirmada por el servidor central.`,
        };
      } catch (err: unknown) {
        if (err instanceof RemoteApiError && !err.isTransientConnectivityFailure) {
          throw err;
        }
        // Transient network/server outage -> fall through to controlled offline queue!
      }
    }

    const localDto: IncidentDto = {
      id,
      code: `LOCAL-${id.slice(0, 4).toUpperCase()}`,
      title: input.title.trim(),
      description: input.description.trim(),
      siteName: input.siteName.trim(),
      category: input.category,
      severity: input.severity,
      status: input.status,
      fieldNotes: input.fieldNotes.trim(),
      assignedToName: user.fullName,
      verifiedBySupervisor: false,
      verifiedAt: null,
      auditCode: null,
      version: 1,
      createdBy: user.fullName,
      updatedBy: user.fullName,
      createdAt: now,
      updatedAt: now,
    };

    const localLog: IncidentLogDto = {
      id: Crypto.randomUUID(),
      incidentId: id,
      authorName: user.fullName,
      actionType: 'created',
      message: 'Registrada localmente sin conexión al servidor (pendiente de sincronización).',
      createdAt: now,
    };

    await upsertIncidentInDb(localDto, 'pending_create');
    await upsertLogsInDb([localLog], 'pending');
    await enqueueMutation(id, 'CREATE_INCIDENT', payload, idempotencyKey);

    await recordObservabilityLog(
      'WARN',
      'SYNC',
      `Servidor inaccesible: incidencia ${localDto.code} almacenada en cola persistente SQLite.`
    );

    return {
      mode: 'QUEUED_OFFLINE',
      incident: { ...localDto, syncStatus: 'pending_create' },
      notice:
        'Servidor no disponible: la incidencia se guardó localmente como PENDIENTE DE CONFIRMACIÓN y se sincronizará al restablecer el servicio.',
    };
  },

  async updateIncidentOfflineFirst(
    baseUrl: string,
    token: string,
    user: UserProfile,
    current: LocalIncident,
    patch: UpdateIncidentInput,
    preferRemoteNow: boolean
  ): Promise<MutationOutcome> {
    const idempotencyKey = Crypto.randomUUID();
    const payload = {
      ...patch,
      baseVersion: current.version,
    };

    // Only attempt immediate remote PATCH if this incident already exists on the server
    if (preferRemoteNow && current.syncStatus !== 'pending_create') {
      try {
        const res = await apiClient.updateIncident(
          baseUrl,
          token,
          current.id,
          payload,
          idempotencyKey
        );
        await upsertIncidentInDb(res.incident, 'synced');
        await upsertLogsInDb(res.logs, 'synced');
        await setMetaValue(LAST_SYNC_META_KEY, res.serverTimestamp);
        await recordObservabilityLog(
          'INFO',
          'SYNC',
          `Incidencia ${res.incident.code} actualizada en servidor (v${res.incident.version}).`
        );
        return {
          mode: 'CONFIRMED_REMOTE',
          incident: { ...res.incident, syncStatus: 'synced' },
          conflictResolved: res.conflictResolved,
          notice: res.conflictResolved
            ? 'Actualización confirmada en servidor con fusión automática de versión.'
            : `Cambios confirmados en el servidor central (v${res.incident.version}).`,
        };
      } catch (err: unknown) {
        if (err instanceof RemoteApiError && !err.isTransientConnectivityFailure) {
          throw err;
        }
      }
    }

    const now = new Date().toISOString();
    const nextSyncStatus: SyncRecordStatus =
      current.syncStatus === 'pending_create' ? 'pending_create' : 'pending_update';

    const updatedLocal: IncidentDto = {
      ...current,
      title: patch.title !== undefined ? patch.title.trim() : current.title,
      description: patch.description !== undefined ? patch.description.trim() : current.description,
      siteName: patch.siteName !== undefined ? patch.siteName.trim() : current.siteName,
      category: patch.category ?? current.category,
      severity: patch.severity ?? current.severity,
      status: patch.status ?? current.status,
      fieldNotes: patch.fieldNotes !== undefined ? patch.fieldNotes.trim() : current.fieldNotes,
      updatedBy: user.fullName,
      updatedAt: now,
    };

    await upsertIncidentInDb(updatedLocal, nextSyncStatus);
    await enqueueMutation(current.id, 'UPDATE_INCIDENT', payload, idempotencyKey);

    await recordObservabilityLog(
      'WARN',
      'SYNC',
      `Actualización local de ${current.code} encolada como pendiente de confirmación remota.`
    );

    return {
      mode: 'QUEUED_OFFLINE',
      incident: { ...updatedLocal, syncStatus: nextSyncStatus },
      notice:
        'Sin confirmación del servidor: cambios guardados localmente en cola pendiente de sincronización.',
    };
  },

  async addFieldLogOfflineFirst(
    baseUrl: string,
    token: string,
    user: UserProfile,
    current: LocalIncident,
    message: string,
    nextStatus: IncidentStatus | undefined,
    preferRemoteNow: boolean
  ): Promise<MutationOutcome> {
    const logId = Crypto.randomUUID();
    const idempotencyKey = Crypto.randomUUID();
    const payload = {
      id: logId,
      message: message.trim(),
      status: nextStatus,
    };

    if (preferRemoteNow && current.syncStatus !== 'pending_create') {
      try {
        const res = await apiClient.addIncidentLog(
          baseUrl,
          token,
          current.id,
          payload,
          idempotencyKey
        );
        await upsertIncidentInDb(res.incident, 'synced');
        await upsertLogsInDb(res.logs, 'synced');
        await setMetaValue(LAST_SYNC_META_KEY, res.serverTimestamp);
        await recordObservabilityLog(
          'INFO',
          'SYNC',
          `Reporte técnico confirmado en servidor para ${res.incident.code}.`
        );
        return {
          mode: 'CONFIRMED_REMOTE',
          incident: { ...res.incident, syncStatus: 'synced' },
          notice: 'Reporte de bitácora confirmado por el servidor central.',
        };
      } catch (err: unknown) {
        if (err instanceof RemoteApiError && !err.isTransientConnectivityFailure) {
          throw err;
        }
      }
    }

    const now = new Date().toISOString();
    const nextSyncStatus: SyncRecordStatus =
      current.syncStatus === 'pending_create' ? 'pending_create' : 'pending_update';

    const updatedLocal: IncidentDto = {
      ...current,
      status: nextStatus ?? current.status,
      updatedBy: user.fullName,
      updatedAt: now,
    };

    const localLog: IncidentLogDto = {
      id: logId,
      incidentId: current.id,
      authorName: user.fullName,
      actionType: nextStatus && nextStatus !== current.status ? 'status_change' : 'note_added',
      message: message.trim(),
      createdAt: now,
    };

    await upsertIncidentInDb(updatedLocal, nextSyncStatus);
    await upsertLogsInDb([localLog], 'pending');
    await enqueueMutation(current.id, 'ADD_LOG', payload, idempotencyKey);

    await recordObservabilityLog(
      'WARN',
      'SYNC',
      `Bitácora de ${current.code} registrada offline en cola SQLite.`
    );

    return {
      mode: 'QUEUED_OFFLINE',
      incident: { ...updatedLocal, syncStatus: nextSyncStatus },
      notice:
        'Sin conexión con el servidor: nota guardada localmente como PENDIENTE DE SINCRONIZACIÓN.',
    };
  },

  /**
   * RF11 / Prueba P06: Operación que EXIGE confirmación inmediata del servidor central
   * (no encolable offline). Si no hay Internet o el backend está detenido, degrada de
   * forma controlada lanzando un error explicativo sin comunicar jamás un éxito falso.
   */
  async requestStrictServerCertification(
    baseUrl: string,
    token: string,
    current: LocalIncident
  ): Promise<{ incident: LocalIncident; auditCode: string }> {
    if (current.syncStatus === 'pending_create') {
      throw new RemoteApiError(
        'VALIDATION',
        'Esta incidencia aún no ha sido sincronizada con el servidor. Sincronícela primero cuando recupere conectividad.'
      );
    }

    try {
      const res = await apiClient.verifyIncidentStrict(baseUrl, token, current.id);
      await upsertIncidentInDb(res.incident, 'synced');
      await upsertLogsInDb(res.logs, 'synced');
      await setMetaValue(LAST_SYNC_META_KEY, res.serverTimestamp);
      const auditCode = res.auditCode ?? res.incident.auditCode ?? 'AUD-VERIFIED';
      await recordObservabilityLog(
        'INFO',
        'SYNC',
        `Certificación remota emitida por servidor para ${res.incident.code}: ${auditCode}.`
      );
      return {
        incident: { ...res.incident, syncStatus: 'synced' },
        auditCode,
      };
    } catch (err: unknown) {
      const reason =
        err instanceof Error ? err.message : 'Servidor central no disponible para certificar.';
      await recordObservabilityLog(
        'WARN',
        'NETWORK',
        `Degradación controlada (RF11/P06): Certificación remota rechazada al no haber confirmación del servidor (${reason}).`
      );
      throw err;
    }
  },
};
