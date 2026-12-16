import 'dotenv/config';
import crypto from 'node:crypto';
import { getDb, mapIncidentRow } from '../db';

/**
 * Script auxiliar para Prueba de Supervivencia P08:
 * "Modificar un dato en el servidor y actualizar desde la aplicación."
 */
const db = getDb();
const target = db
  .prepare('SELECT * FROM incidents ORDER BY updated_at DESC LIMIT 1')
  .get() as Record<string, unknown> | undefined;

if (!target) {
  console.error('No existen incidencias en la base de datos.');
  process.exit(1);
}

const current = mapIncidentRow(target);
const now = new Date().toISOString();
const timeLabel = now.slice(11, 19);
const nextVersion = current.version + 1;
const updatedNote = `${current.fieldNotes}\n[Actualización Central ${timeLabel} UTC]: Parámetros telecontrolados ajustados desde SCADA central.`.trim();

db.prepare(`
  UPDATE incidents
  SET field_notes = ?, version = ?, updated_by = 'SCADA Centro Control', updated_at = ?
  WHERE id = ?
`).run(updatedNote, nextVersion, now, current.id);

db.prepare(`
  INSERT INTO incident_logs (id, incident_id, author_name, action_type, message, created_at)
  VALUES (?, ?, 'SCADA Centro Control', 'updated', ?, ?)
`).run(
  crypto.randomUUID(),
  current.id,
  `Modificación directa en servidor (P08) aplicada a ${current.code} -> versión v${nextVersion}.`,
  now
);

console.log(`[P08 OK] Incidencia ${current.code} (${current.title}) modificada en el servidor a versión v${nextVersion}.`);
console.log('Ahora actualice (Pull-to-refresh o Sincronizar) en la aplicación móvil para verificar P08.');
