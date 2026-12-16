import { Router } from 'express';
import { getDb, mapUserRow } from '../db';
import { requireAuth } from '../middleware';
import { issueToken, verifyPassword } from '../security';

export const authRouter = Router();

authRouter.post('/login', (req, res) => {
  const email = String(req.body?.email ?? '').trim().toLowerCase();
  const password = String(req.body?.password ?? '');

  if (!email || !password) {
    res.status(400).json({
      error: 'VALIDATION_ERROR',
      message: 'Debe ingresar correo electrónico y contraseña.',
    });
    return;
  }

  const db = getDb();
  const userRow = db
    .prepare('SELECT * FROM users WHERE LOWER(email) = ?')
    .get(email) as Record<string, unknown> | undefined;

  if (!userRow || !verifyPassword(password, String(userRow.password_hash))) {
    res.status(401).json({
      error: 'INVALID_CREDENTIALS',
      message: 'Credenciales incorrectas. Verifique su correo y contraseña.',
    });
    return;
  }

  const user = mapUserRow(userRow);
  const { token, expiresAt } = issueToken(user);

  res.status(200).json({
    token,
    expiresAt,
    user,
    serverTimestamp: new Date().toISOString(),
  });
});

authRouter.get('/me', requireAuth, (req, res) => {
  const db = getDb();
  const userRow = db
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(req.authUser!.sub) as Record<string, unknown> | undefined;

  if (!userRow) {
    res.status(404).json({
      error: 'USER_NOT_FOUND',
      message: 'El usuario asociado a la sesión ya no existe.',
    });
    return;
  }

  res.status(200).json({
    user: mapUserRow(userRow),
    serverTimestamp: new Date().toISOString(),
  });
});

authRouter.post('/logout', requireAuth, (req, res) => {
  const db = getDb();
  db.prepare(
    'INSERT OR IGNORE INTO revoked_tokens (jti, revoked_at) VALUES (?, ?)'
  ).run(req.authUser!.jti, new Date().toISOString());

  res.status(200).json({
    ok: true,
    message: 'Sesión finalizada y token revocado en el servidor.',
    serverTimestamp: new Date().toISOString(),
  });
});
