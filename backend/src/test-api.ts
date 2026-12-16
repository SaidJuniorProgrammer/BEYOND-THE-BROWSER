import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

// Isolate test database so real dev DB isn't polluted
const testDbPath = path.resolve(process.cwd(), './data/test-fieldops.db');
for (const ext of ['', '-wal', '-shm']) {
  if (fs.existsSync(testDbPath + ext)) {
    fs.unlinkSync(testDbPath + ext);
  }
}
process.env.DB_PATH = testDbPath;

import { createApp } from './app';

async function runTests() {
  const app = createApp();
  const server = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => server.once('listening', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to bind test server');
  }
  const baseUrl = `http://127.0.0.1:${address.port}/api`;

  try {
    // 1. Health endpoint
    const healthRes = await fetch(`${baseUrl}/health`);
    assert.equal(healthRes.status, 200);
    const healthJson = (await healthRes.json()) as { status: string };
    assert.equal(healthJson.status, 'ok');

    // 2. Login
    const loginRes = await fetch(`${baseUrl}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'tecnico@fieldops.ec',
        password: 'FieldOps2026!',
      }),
    });
    assert.equal(loginRes.status, 200);
    const loginData = (await loginRes.json()) as { token: string; user: { email: string } };
    assert.ok(loginData.token);
    assert.equal(loginData.user.email, 'tecnico@fieldops.ec');

    const authHeaders = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${loginData.token}`,
    };

    // 3. List seeded incidents
    const listRes = await fetch(`${baseUrl}/incidents`, { headers: authHeaders });
    assert.equal(listRes.status, 200);
    const listData = (await listRes.json()) as { items: Array<{ id: string; version: number }> };
    assert.ok(listData.items.length >= 5);

    // 4. Create incident with Idempotency Key and verify replay does not duplicate
    const idemKey = crypto.randomUUID();
    const clientIncidentId = crypto.randomUUID();
    const payload = {
      id: clientIncidentId,
      title: 'Falla de telemetría RTU-19',
      description: 'Sin trama Modbus desde concentrador secundario.',
      siteName: 'Subestación Sur',
      category: 'network',
      severity: 'high',
      status: 'open',
      fieldNotes: 'Registrado en prueba automatizada.',
    };

    const createRes1 = await fetch(`${baseUrl}/incidents`, {
      method: 'POST',
      headers: { ...authHeaders, 'X-Idempotency-Key': idemKey },
      body: JSON.stringify(payload),
    });
    assert.equal(createRes1.status, 201);
    const created1 = (await createRes1.json()) as { incident: { id: string; code: string; version: number } };
    assert.equal(created1.incident.id, clientIncidentId);

    const createRes2 = await fetch(`${baseUrl}/incidents`, {
      method: 'POST',
      headers: { ...authHeaders, 'X-Idempotency-Key': idemKey },
      body: JSON.stringify(payload),
    });
    assert.equal(createRes2.status, 201);
    assert.equal(createRes2.headers.get('x-idempotent-replay'), 'true');
    const created2 = (await createRes2.json()) as { incident: { code: string } };
    assert.equal(created2.incident.code, created1.incident.code);

    // 5. Update incident + conflict resolution check
    const patchRes1 = await fetch(`${baseUrl}/incidents/${clientIncidentId}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        status: 'in_progress',
        fieldNotes: 'Nota desde servidor central.',
        baseVersion: 1,
      }),
    });
    assert.equal(patchRes1.status, 200);

    // Simulate offline client updating from stale baseVersion=1
    const patchConflictRes = await fetch(`${baseUrl}/incidents/${clientIncidentId}`, {
      method: 'PATCH',
      headers: authHeaders,
      body: JSON.stringify({
        status: 'resolved',
        fieldNotes: 'Nota capturada offline en campo.',
        baseVersion: 1,
      }),
    });
    assert.equal(patchConflictRes.status, 200);
    const conflictJson = (await patchConflictRes.json()) as {
      conflictResolved: boolean;
      incident: { fieldNotes: string; version: number };
    };
    assert.equal(conflictJson.conflictResolved, true);
    assert.equal(conflictJson.incident.version, 3);
    assert.ok(conflictJson.incident.fieldNotes.includes('Fusión Offline'));

    // 6. Strict remote verification seal (P06 / RF11 endpoint)
    const verifyRes = await fetch(`${baseUrl}/incidents/${clientIncidentId}/verify`, {
      method: 'POST',
      headers: authHeaders,
    });
    assert.equal(verifyRes.status, 200);
    const verifyJson = (await verifyRes.json()) as { auditCode: string };
    assert.ok(verifyJson.auditCode.startsWith('AUD-'));

    // 7. Logout revokes JWT (RF12)
    const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
      method: 'POST',
      headers: authHeaders,
    });
    assert.equal(logoutRes.status, 200);

    const meAfterLogout = await fetch(`${baseUrl}/auth/me`, {
      headers: authHeaders,
    });
    assert.equal(meAfterLogout.status, 401);

    console.log('ALL BACKEND TESTS PASSED SUCCESSFULLY!');
  } finally {
    server.close();
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
