import * as SQLite from 'expo-sqlite';
import { ObservabilityLogEntry } from '../remote/contracts';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

export function getLocalDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = initializeDatabase();
  }
  return dbPromise;
}

async function initializeDatabase(): Promise<SQLite.SQLiteDatabase> {
  const db = await SQLite.openDatabaseAsync('fieldops_resilience_v1.db');

  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS incidents (
      id TEXT PRIMARY KEY NOT NULL,
      code TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      site_name TEXT NOT NULL,
      category TEXT NOT NULL,
      severity TEXT NOT NULL,
      status TEXT NOT NULL,
      field_notes TEXT NOT NULL DEFAULT '',
      assigned_to_name TEXT NOT NULL,
      verified_by_supervisor INTEGER NOT NULL DEFAULT 0,
      verified_at TEXT,
      audit_code TEXT,
      version INTEGER NOT NULL DEFAULT 1,
      created_by TEXT NOT NULL,
      updated_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      sync_status TEXT NOT NULL DEFAULT 'synced'
    );

    CREATE TABLE IF NOT EXISTS incident_logs (
      id TEXT PRIMARY KEY NOT NULL,
      incident_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      action_type TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL,
      sync_status TEXT NOT NULL DEFAULT 'synced'
    );

    CREATE TABLE IF NOT EXISTS sync_queue (
      id TEXT PRIMARY KEY NOT NULL,
      idempotency_key TEXT NOT NULL UNIQUE,
      entity_id TEXT NOT NULL,
      operation_type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      attempts INTEGER NOT NULL DEFAULT 0,
      last_error TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      meta_key TEXT PRIMARY KEY NOT NULL,
      meta_value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS observability_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      level TEXT NOT NULL,
      category TEXT NOT NULL,
      message TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  return db;
}

export async function getMetaValue(key: string): Promise<string | null> {
  const db = await getLocalDb();
  const row = await db.getFirstAsync<{ meta_value: string }>(
    'SELECT meta_value FROM app_meta WHERE meta_key = ?',
    [key]
  );
  return row ? row.meta_value : null;
}

export async function setMetaValue(key: string, value: string): Promise<void> {
  const db = await getLocalDb();
  await db.runAsync(
    `INSERT INTO app_meta (meta_key, meta_value)
     VALUES (?, ?)
     ON CONFLICT(meta_key) DO UPDATE SET meta_value = excluded.meta_value`,
    [key, value]
  );
}

export async function deleteMetaValue(key: string): Promise<void> {
  const db = await getLocalDb();
  await db.runAsync('DELETE FROM app_meta WHERE meta_key = ?', [key]);
}

export async function recordObservabilityLog(
  level: ObservabilityLogEntry['level'],
  category: ObservabilityLogEntry['category'],
  message: string
): Promise<void> {
  try {
    const db = await getLocalDb();
    const now = new Date().toISOString();
    await db.runAsync(
      `INSERT INTO observability_logs (level, category, message, created_at)
       VALUES (?, ?, ?, ?)`,
      [level, category, message, now]
    );
    // Keep table bounded to latest 200 entries for performance (RNF06)
    await db.runAsync(
      `DELETE FROM observability_logs
       WHERE id NOT IN (
         SELECT id FROM observability_logs ORDER BY id DESC LIMIT 200
       )`
    );
  } catch {
    // Observability logging must never crash the application
  }
}

export async function listObservabilityLogs(limit = 80): Promise<ObservabilityLogEntry[]> {
  const db = await getLocalDb();
  const rows = await db.getAllAsync<{
    id: number;
    level: ObservabilityLogEntry['level'];
    category: ObservabilityLogEntry['category'];
    message: string;
    created_at: string;
  }>('SELECT * FROM observability_logs ORDER BY id DESC LIMIT ?', [limit]);

  return rows.map((r) => ({
    id: r.id,
    level: r.level,
    category: r.category,
    message: r.message,
    createdAt: r.created_at,
  }));
}

export async function clearObservabilityLogs(): Promise<void> {
  const db = await getLocalDb();
  await db.runAsync('DELETE FROM observability_logs');
}

/**
 * RF12: Limpia todos los datos operativos del usuario al cerrar sesión para
 * evitar acceso indebido por otros usuarios del dispositivo.
 */
export async function wipeUserOperationalData(): Promise<void> {
  const db = await getLocalDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM incident_logs');
    await db.runAsync('DELETE FROM incidents');
    await db.runAsync('DELETE FROM sync_queue');
    await db.runAsync("DELETE FROM app_meta WHERE meta_key IN ('last_sync_at', 'active_user_id')");
  });
}
