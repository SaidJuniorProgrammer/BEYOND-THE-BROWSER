import { NextFunction, Request, Response } from 'express';
import { getDb } from './db';
import { verifyToken } from './security';
import { AuthTokenPayload } from './types';

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthTokenPayload;
    }
  }
}

export function requestObserver(req: Request, res: Response, next: NextFunction): void {
  const startedAt = Date.now();
  res.on('finish', () => {
    const durationMs = Date.now() - startedAt;
    const idem = req.header('X-Idempotency-Key') ? ' [idempotent-req]' : '';
    const replay = res.getHeader('X-Idempotent-Replay') ? ' [REPLAY]' : '';
    console.log(
      `[${new Date().toISOString()}] ${req.method} ${req.originalUrl} -> ${res.statusCode} (${durationMs}ms)${idem}${replay}`
    );
  });
  next();
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const authHeader = req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      error: 'UNAUTHORIZED',
      message: 'Se requiere un token Bearer válido para acceder a este recurso.',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  try {
    const payload = verifyToken(token);
    const db = getDb();
    const revoked = db
      .prepare('SELECT jti FROM revoked_tokens WHERE jti = ?')
      .get(payload.jti) as { jti: string } | undefined;

    if (revoked) {
      res.status(401).json({
        error: 'TOKEN_REVOKED',
        message: 'La sesión fue cerrada e invalidada. Inicie sesión nuevamente.',
      });
      return;
    }

    req.authUser = payload;
    next();
  } catch {
    res.status(401).json({
      error: 'INVALID_TOKEN',
      message: 'El token de sesión es inválido o ha expirado.',
    });
  }
}

export function withIdempotency(req: Request, res: Response, next: NextFunction): void {
  const rawKey = req.header('X-Idempotency-Key')?.trim();
  if (!rawKey || !req.authUser) {
    next();
    return;
  }

  const scopedKey = `${req.authUser.sub}:${rawKey}`;
  const db = getDb();
  const existing = db
    .prepare(
      'SELECT status_code, response_body FROM idempotency_keys WHERE idempotency_key = ?'
    )
    .get(scopedKey) as { status_code: number; response_body: string } | undefined;

  if (existing) {
    res.setHeader('X-Idempotent-Replay', 'true');
    res.status(existing.status_code).json(JSON.parse(existing.response_body));
    return;
  }

  const originalJson = res.json.bind(res);
  res.json = ((body: unknown) => {
    if (res.statusCode >= 200 && res.statusCode < 300) {
      try {
        db.prepare(
          `INSERT OR IGNORE INTO idempotency_keys
           (idempotency_key, user_id, method, route_path, status_code, response_body, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        ).run(
          scopedKey,
          req.authUser!.sub,
          req.method,
          req.originalUrl,
          res.statusCode,
          JSON.stringify(body),
          new Date().toISOString()
        );
      } catch (err) {
        console.error('[IdempotencyStoreError]', err);
      }
    }
    return originalJson(body);
  }) as Response['json'];

  next();
}
