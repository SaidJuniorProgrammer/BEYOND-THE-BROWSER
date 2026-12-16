import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { hashPassword } from './security';
import { Incident, IncidentCategory, IncidentLog, IncidentLogAction, IncidentSeverity, IncidentStatus, UserPublic, UserRole } from './types';

let dbInstance: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (dbInstance) {
    return dbInstance;
  }

  const dbPathEnv = process.env.DB_PATH || './data/fieldops.db';
  const resolvedPath = path.resolve(process.cwd(), dbPathEnv);
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });

  const db = new DatabaseSync(resolvedPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');

  initializeSchema(db);
  seedIfEmpty(db);

  dbInstance = db;
  return db;
}

function initializeSchema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('technician', 'supervisor')),
      unit TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS revoked_tokens (
      jti TEXT PRIMARY KEY,
      revoked_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      site_name TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('electrical', 'network', 'hydraulic', 'structural')),
      severity TEXT NOT NULL CHECK(severity IN ('low', 'medium', 'high', 'critical')),
      status TEXT NOT NULL CHECK(status IN ('open', 'in_progress', 'resolved')),
      field_notes TEXT NOT NULL DEFAULT '',
      assigned_to_name TEXT NOT NULL,
      verified_by_supervisor INTEGER NOT NULL DEFAULT 0,
      verified_at TEXT,
      audit_code TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      updated_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS incident_logs (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      action_type TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (incident_id) REFERENCES incidents(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS idempotency_keys (
      idempotency_key TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      method TEXT NOT NULL,
      route_path TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      response_body TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);
}

function seedIfEmpty(db: DatabaseSync): void {
  const countRow = db.prepare('SELECT COUNT(*) as total FROM users').get() as { total: number };
  if (countRow.total > 0) {
    return;
  }

  const now = new Date().toISOString();
  const demoTechPass = process.env.DEMO_TECH_PASSWORD || 'FieldOps2026!';
  const demoSupPass = process.env.DEMO_SUPERVISOR_PASSWORD || 'Supervisor2026!';

  const insertUser = db.prepare(`
    INSERT INTO users (id, email, password_hash, full_name, role, unit, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  insertUser.run(
    'usr-tech-01',
    'tecnico@fieldops.ec',
    hashPassword(demoTechPass),
    'Carlos Mendoza',
    'technician',
    'Cuadrilla Técnica Sierra Norte',
    now
  );

  insertUser.run(
    'usr-sup-01',
    'supervisor@fieldops.ec',
    hashPassword(demoSupPass),
    'Elena Viteri',
    'supervisor',
    'Centro de Control Nacional',
    now
  );

  const seedIncidents: Array<{
    id: string;
    code: string;
    title: string;
    description: string;
    siteName: string;
    category: IncidentCategory;
    severity: IncidentSeverity;
    status: IncidentStatus;
    fieldNotes: string;
    assignedToName: string;
    offsetMinutes: number;
  }> = [
    {
      id: 'inc-2026-0001',
      code: 'INC-2026-001',
      title: 'Fluctuación de voltaje en transformador T-04',
      description: 'Se registran caídas intermitentes de tensión en barra secundaria de 13.8kV tras tormenta eléctrica.',
      siteName: 'Subestación Quito Norte - Sector Pomasqui',
      category: 'electrical',
      severity: 'critical',
      status: 'in_progress',
      fieldNotes: 'Aisladores inspeccionados visualmente. Pendiente termografía infrarroja en bornes de alta.',
      assignedToName: 'Carlos Mendoza',
      offsetMinutes: -180,
    },
    {
      id: 'inc-2026-0002',
      code: 'INC-2026-002',
      title: 'Pérdida de redundancia en enlace troncal FO-12',
      description: 'Atenuación superior a 28 dB detectada en hilo secundario de fibra óptica interprovincial.',
      siteName: 'Nodo Telecomunicaciones Alóag - Km 34',
      category: 'network',
      severity: 'high',
      status: 'open',
      fieldNotes: 'Tráfico conmutado temporalmente a ruta microondas de respaldo.',
      assignedToName: 'Carlos Mendoza',
      offsetMinutes: -140,
    },
    {
      id: 'inc-2026-0003',
      code: 'INC-2026-003',
      title: 'Baja presión diferencial en válvula reguladora V-09',
      description: 'Sensor telemétrico reporta presión de salida 18% por debajo del umbral operativo nominal.',
      siteName: 'Estación de Bombeo Papallacta - Tramo 2',
      category: 'hydraulic',
      severity: 'medium',
      status: 'open',
      fieldNotes: 'Zona sin cobertura celular estable; requiere verificación manual de manómetro en cámara subterránea.',
      assignedToName: 'Carlos Mendoza',
      offsetMinutes: -95,
    },
    {
      id: 'inc-2026-0004',
      code: 'INC-2026-004',
      title: 'Corrosión en anclajes de torre arriostrada M-07',
      description: 'Inspección preventiva detectó oxidación superficial en tensores inferiores del costado occidental.',
      siteName: 'Repetidora Cerro Pilisurco - Cotopaxi',
      category: 'structural',
      severity: 'low',
      status: 'in_progress',
      fieldNotes: 'Se aplicó anticorrosivo base zinc en dos tensores; falta ajuste dinamométrico.',
      assignedToName: 'Elena Viteri',
      offsetMinutes: -60,
    },
    {
      id: 'inc-2026-0005',
      code: 'INC-2026-005',
      title: 'Respaldo UPS banco B completado tras cambio de celdas',
      description: 'Sustitución programada de 8 baterías VRLA 12V-100Ah en gabinete de respaldo crítico.',
      siteName: 'Centro de Control Regional Ambato',
      category: 'electrical',
      severity: 'medium',
      status: 'resolved',
      fieldNotes: 'Prueba de descarga en frío superada con autonomía efectiva de 94 minutos.',
      assignedToName: 'Carlos Mendoza',
      offsetMinutes: -30,
    },
  ];

  const insertIncident = db.prepare(`
    INSERT INTO incidents (
      id, code, title, description, site_name, category, severity, status,
      field_notes, assigned_to_name, verified_by_supervisor, verified_at, audit_code,
      version, created_by, updated_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertLog = db.prepare(`
    INSERT INTO incident_logs (id, incident_id, author_name, action_type, message, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const item of seedIncidents) {
    const timestamp = new Date(Date.now() + item.offsetMinutes * 60_000).toISOString();
    insertIncident.run(
      item.id,
      item.code,
      item.title,
      item.description,
      item.siteName,
      item.category,
      item.severity,
      item.status,
      item.fieldNotes,
      item.assignedToName,
      item.status === 'resolved' ? 1 : 0,
      item.status === 'resolved' ? timestamp : null,
      item.status === 'resolved' ? 'AUD-2026-INIT' : null,
      1,
      'Elena Viteri',
      item.assignedToName,
      timestamp,
      timestamp
    );

    insertLog.run(
      crypto.randomUUID(),
      item.id,
      'Elena Viteri',
      'created',
      `Orden ${item.code} registrada en sistema central para ${item.siteName}.`,
      timestamp
    );
  }
}

export function mapUserRow(row: Record<string, unknown>): UserPublic {
  return {
    id: String(row.id),
    email: String(row.email),
    fullName: String(row.full_name),
    role: String(row.role) as UserRole,
    unit: String(row.unit),
  };
}

export function mapIncidentRow(row: Record<string, unknown>): Incident {
  return {
    id: String(row.id),
    code: String(row.code),
    title: String(row.title),
    description: String(row.description),
    siteName: String(row.site_name),
    category: String(row.category) as IncidentCategory,
    severity: String(row.severity) as IncidentSeverity,
    status: String(row.status) as IncidentStatus,
    fieldNotes: String(row.field_notes ?? ''),
    assignedToName: String(row.assigned_to_name),
    verifiedBySupervisor: Number(row.verified_by_supervisor) === 1,
    verifiedAt: row.verified_at ? String(row.verified_at) : null,
    auditCode: row.audit_code ? String(row.audit_code) : null,
    version: Number(row.version),
    createdBy: String(row.created_by),
    updatedBy: String(row.updated_by),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapIncidentLogRow(row: Record<string, unknown>): IncidentLog {
  return {
    id: String(row.id),
    incidentId: String(row.incident_id),
    authorName: String(row.author_name),
    actionType: String(row.action_type) as IncidentLogAction,
    message: String(row.message),
    createdAt: String(row.created_at),
  };
}

export function generateNextIncidentCode(db: DatabaseSync): string {
  const row = db
    .prepare('SELECT MAX(CAST(SUBSTR(code, 10) AS INTEGER)) as max_seq FROM incidents')
    .get() as { max_seq: number | null };
  const nextNum = (row?.max_seq ?? 0) + 1;
  return `INC-2026-${String(nextNum).padStart(3, '0')}`;
}
