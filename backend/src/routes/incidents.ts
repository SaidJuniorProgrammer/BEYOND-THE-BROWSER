import crypto from 'node:crypto';
import { Router } from 'express';
import {
  generateNextIncidentCode,
  getDb,
  mapIncidentLogRow,
  mapIncidentRow,
} from '../db';
import { requireAuth, withIdempotency } from '../middleware';
import { IncidentCategory, IncidentSeverity, IncidentStatus } from '../types';

export const incidentsRouter = Router();

const VALID_CATEGORIES: IncidentCategory[] = ['electrical', 'network', 'hydraulic', 'structural'];
const VALID_SEVERITIES: IncidentSeverity[] = ['low', 'medium', 'high', 'critical'];
const VALID_STATUSES: IncidentStatus[] = ['open', 'in_progress', 'resolved'];

incidentsRouter.use(requireAuth);

incidentsRouter.get('/', (_req, res) => {
  const db = getDb();
  const incidentRows = db
    .prepare('SELECT * FROM incidents ORDER BY updated_at DESC')
    .all() as Array<Record<string, unknown>>;

  const logRows = db
    .prepare('SELECT * FROM incident_logs ORDER BY created_at DESC')
    .all() as Array<Record<string, unknown>>;

  res.status(200).json({
    items: incidentRows.map(mapIncidentRow),
    logs: logRows.map(mapIncidentLogRow),
    serverTimestamp: new Date().toISOString(),
  });
});

incidentsRouter.get('/:id', (req, res) => {
  const db = getDb();
  const incidentRow = db
    .prepare('SELECT * FROM incidents WHERE id = ?')
    .get(req.params.id) as Record<string, unknown> | undefined;

  if (!incidentRow) {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: 'No se encontró la incidencia solicitada en el servidor.',
    });
    return;
  }

  const logRows = db
    .prepare('SELECT * FROM incident_logs WHERE incident_id = ? ORDER BY created_at DESC')
    .all(req.params.id) as Array<Record<string, unknown>>;

  res.status(200).json({
    incident: mapIncidentRow(incidentRow),
    logs: logRows.map(mapIncidentLogRow),
    serverTimestamp: new Date().toISOString(),
  });
});

incidentsRouter.post('/', withIdempotency, (req, res) => {
  const db = getDb();
  const user = req.authUser!;

  const clientId = typeof req.body?.id === 'string' && req.body.id.trim().length >= 8
    ? req.body.id.trim()
    : crypto.randomUUID();
  const title = String(req.body?.title ?? '').trim();
  const description = String(req.body?.description ?? '').trim();
  const siteName = String(req.body?.siteName ?? '').trim();
  const category = String(req.body?.category ?? 'electrical') as IncidentCategory;
  const severity = String(req.body?.severity ?? 'medium') as IncidentSeverity;
  const status = String(req.body?.status ?? 'open') as IncidentStatus;
  const fieldNotes = String(req.body?.fieldNotes ?? '').trim();
  const assignedToName = String(req.body?.assignedToName ?? user.fullName).trim() || user.fullName;

  if (!title || !description || !siteName) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Título, descripción y ubicación/sitio son obligatorios.',
    });
    return;
  }

  if (
    !VALID_CATEGORIES.includes(category) ||
    !VALID_SEVERITIES.includes(severity) ||
    !VALID_STATUSES.includes(status)
  ) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Categoría, severidad o estado contienen valores no permitidos.',
    });
    return;
  }

  // If clientId already exists (e.g., retry with a new idempotency key), return existing smoothly
  const existingRow = db
    .prepare('SELECT * FROM incidents WHERE id = ?')
    .get(clientId) as Record<string, unknown> | undefined;

  if (existingRow) {
    const existingLogs = db
      .prepare('SELECT * FROM incident_logs WHERE incident_id = ? ORDER BY created_at DESC')
      .all(clientId) as Array<Record<string, unknown>>;
    res.status(200).json({
      incident: mapIncidentRow(existingRow),
      logs: existingLogs.map(mapIncidentLogRow),
      serverTimestamp: new Date().toISOString(),
    });
    return;
  }

  const now = new Date().toISOString();
  const code = generateNextIncidentCode(db);

  db.prepare(`
    INSERT INTO incidents (
      id, code, title, description, site_name, category, severity, status,
      field_notes, assigned_to_name, verified_by_supervisor, verified_at, audit_code,
      version, created_by, updated_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, NULL, 1, ?, ?, ?, ?)
  `).run(
    clientId,
    code,
    title,
    description,
    siteName,
    category,
    severity,
    status,
    fieldNotes,
    assignedToName,
    user.fullName,
    user.fullName,
    now,
    now
  );

  const logId = crypto.randomUUID();
  db.prepare(`
    INSERT INTO incident_logs (id, incident_id, author_name, action_type, message, created_at)
    VALUES (?, ?, ?, 'created', ?, ?)
  `).run(
    logId,
    clientId,
    user.fullName,
    `Incidencia ${code} registrada y confirmada en servidor central (${siteName}).`,
    now
  );

  const createdRow = db
    .prepare('SELECT * FROM incidents WHERE id = ?')
    .get(clientId) as Record<string, unknown>;
  const logs = db
    .prepare('SELECT * FROM incident_logs WHERE incident_id = ? ORDER BY created_at DESC')
    .all(clientId) as Array<Record<string, unknown>>;

  res.status(201).json({
    incident: mapIncidentRow(createdRow),
    logs: logs.map(mapIncidentLogRow),
    serverTimestamp: now,
  });
});

incidentsRouter.patch('/:id', withIdempotency, (req, res) => {
  const db = getDb();
  const user = req.authUser!;
  const incidentId = String(req.params.id);

  const existingRow = db
    .prepare('SELECT * FROM incidents WHERE id = ?')
    .get(incidentId) as Record<string, unknown> | undefined;

  if (!existingRow) {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: 'La incidencia a actualizar no existe en el servidor.',
    });
    return;
  }

  const current = mapIncidentRow(existingRow);
  const baseVersion = typeof req.body?.baseVersion === 'number' ? req.body.baseVersion : current.version;
  const conflictDetected = baseVersion < current.version;

  const nextTitle = req.body?.title !== undefined ? String(req.body.title).trim() : current.title;
  const nextDesc = req.body?.description !== undefined ? String(req.body.description).trim() : current.description;
  const nextSite = req.body?.siteName !== undefined ? String(req.body.siteName).trim() : current.siteName;
  const nextCategory = (req.body?.category ?? current.category) as IncidentCategory;
  const nextSeverity = (req.body?.severity ?? current.severity) as IncidentSeverity;
  const nextStatus = (req.body?.status ?? current.status) as IncidentStatus;
  const incomingNotes = req.body?.fieldNotes !== undefined ? String(req.body.fieldNotes).trim() : current.fieldNotes;

  if (!nextTitle || !nextDesc || !nextSite) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Título, descripción y ubicación no pueden quedar vacíos.',
    });
    return;
  }

  if (
    !VALID_CATEGORIES.includes(nextCategory) ||
    !VALID_SEVERITIES.includes(nextSeverity) ||
    !VALID_STATUSES.includes(nextStatus)
  ) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Categoría, severidad o estado inválidos.',
    });
    return;
  }

  // Conflict resolution policy: preserve both server notes & offline field notes if diverged
  let mergedNotes = incomingNotes;
  if (
    conflictDetected &&
    current.fieldNotes &&
    incomingNotes &&
    current.fieldNotes !== incomingNotes &&
    !incomingNotes.includes(current.fieldNotes)
  ) {
    mergedNotes = `${current.fieldNotes}\n[Fusión Offline v${baseVersion}->v${current.version + 1}]: ${incomingNotes}`;
  }

  const now = new Date().toISOString();
  const nextVersion = current.version + 1;

  db.prepare(`
    UPDATE incidents
    SET title = ?, description = ?, site_name = ?, category = ?, severity = ?, status = ?,
        field_notes = ?, version = ?, updated_by = ?, updated_at = ?
    WHERE id = ?
  `).run(
    nextTitle,
    nextDesc,
    nextSite,
    nextCategory,
    nextSeverity,
    nextStatus,
    mergedNotes,
    nextVersion,
    user.fullName,
    now,
    incidentId
  );

  const actionType = conflictDetected
    ? 'conflict_merged'
    : nextStatus !== current.status
    ? 'status_change'
    : 'updated';

  const summaryParts: string[] = [];
  if (nextStatus !== current.status) {
    summaryParts.push(`Estado cambiado de ${current.status} a ${nextStatus}`);
  }
  if (nextSeverity !== current.severity) {
    summaryParts.push(`Severidad ajustada a ${nextSeverity}`);
  }
  if (conflictDetected) {
    summaryParts.push(`Conflicto de versión resuelto automáticamente (base v${baseVersion} sobre servidor v${current.version})`);
  }
  if (summaryParts.length === 0) {
    summaryParts.push(`Datos técnicos actualizados (v${nextVersion})`);
  }

  db.prepare(`
    INSERT INTO incident_logs (id, incident_id, author_name, action_type, message, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    crypto.randomUUID(),
    incidentId,
    user.fullName,
    actionType,
    summaryParts.join(' · '),
    now
  );

  const updatedRow = db
    .prepare('SELECT * FROM incidents WHERE id = ?')
    .get(incidentId) as Record<string, unknown>;
  const logs = db
    .prepare('SELECT * FROM incident_logs WHERE incident_id = ? ORDER BY created_at DESC')
    .all(incidentId) as Array<Record<string, unknown>>;

  res.status(200).json({
    incident: mapIncidentRow(updatedRow),
    logs: logs.map(mapIncidentLogRow),
    conflictResolved: conflictDetected,
    serverTimestamp: now,
  });
});

incidentsRouter.post('/:id/logs', withIdempotency, (req, res) => {
  const db = getDb();
  const user = req.authUser!;
  const incidentId = String(req.params.id);
  const message = String(req.body?.message ?? '').trim();
  const nextStatus = req.body?.status as IncidentStatus | undefined;

  if (!message) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'El mensaje de bitácora técnica no puede estar vacío.',
    });
    return;
  }

  const existingRow = db
    .prepare('SELECT * FROM incidents WHERE id = ?')
    .get(incidentId) as Record<string, unknown> | undefined;

  if (!existingRow) {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: 'No existe la incidencia asociada a esta bitácora.',
    });
    return;
  }

  const current = mapIncidentRow(existingRow);
  const now = new Date().toISOString();
  const logId =
    typeof req.body?.id === 'string' && req.body.id.trim().length >= 8
      ? req.body.id.trim()
      : crypto.randomUUID();

  let appliedStatus = current.status;
  if (nextStatus && VALID_STATUSES.includes(nextStatus)) {
    appliedStatus = nextStatus;
  }

  db.prepare(`
    UPDATE incidents
    SET status = ?, version = version + 1, updated_by = ?, updated_at = ?
    WHERE id = ?
  `).run(appliedStatus, user.fullName, now, incidentId);

  db.prepare(`
    INSERT OR IGNORE INTO incident_logs (id, incident_id, author_name, action_type, message, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    logId,
    incidentId,
    user.fullName,
    appliedStatus !== current.status ? 'status_change' : 'note_added',
    message,
    now
  );

  const updatedRow = db
    .prepare('SELECT * FROM incidents WHERE id = ?')
    .get(incidentId) as Record<string, unknown>;
  const logs = db
    .prepare('SELECT * FROM incident_logs WHERE incident_id = ? ORDER BY created_at DESC')
    .all(incidentId) as Array<Record<string, unknown>>;

  res.status(201).json({
    incident: mapIncidentRow(updatedRow),
    logs: logs.map(mapIncidentLogRow),
    serverTimestamp: now,
  });
});

// Strict Remote-Only Operation (RF11 / P06): Generates cryptographic server audit seal.
// Requires live confirmation from central server; cannot be forged locally offline.
incidentsRouter.post('/:id/verify', (req, res) => {
  const db = getDb();
  const user = req.authUser!;
  const incidentId = String(req.params.id);

  const existingRow = db
    .prepare('SELECT * FROM incidents WHERE id = ?')
    .get(incidentId) as Record<string, unknown> | undefined;

  if (!existingRow) {
    res.status(404).json({
      error: 'NOT_FOUND',
      message: 'La incidencia no existe en el servidor.',
    });
    return;
  }

  const now = new Date().toISOString();
  const auditCode = `AUD-${crypto
    .createHash('sha256')
    .update(`${incidentId}:${user.sub}:${now}`)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase()}`;

  db.prepare(`
    UPDATE incidents
    SET verified_by_supervisor = 1,
        verified_at = ?,
        audit_code = ?,
        version = version + 1,
        updated_by = ?,
        updated_at = ?
    WHERE id = ?
  `).run(now, auditCode, user.fullName, now, incidentId);

  db.prepare(`
    INSERT INTO incident_logs (id, incident_id, author_name, action_type, message, created_at)
    VALUES (?, ?, ?, 'verified', ?, ?)
  `).run(
    crypto.randomUUID(),
    incidentId,
    user.fullName,
    `Certificación remota emitida por servidor central con sello ${auditCode}.`,
    now
  );

  const updatedRow = db
    .prepare('SELECT * FROM incidents WHERE id = ?')
    .get(incidentId) as Record<string, unknown>;
  const logs = db
    .prepare('SELECT * FROM incident_logs WHERE incident_id = ? ORDER BY created_at DESC')
    .all(incidentId) as Array<Record<string, unknown>>;

  res.status(200).json({
    incident: mapIncidentRow(updatedRow),
    logs: logs.map(mapIncidentLogRow),
    auditCode,
    serverTimestamp: now,
  });
});
