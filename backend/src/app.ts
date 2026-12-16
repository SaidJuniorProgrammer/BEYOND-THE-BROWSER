import cors from 'cors';
import express from 'express';
import { getDb } from './db';
import { requestObserver } from './middleware';
import { authRouter } from './routes/auth';
import { incidentsRouter } from './routes/incidents';

export function createApp() {
  // Ensure SQLite database is initialized and seeded on startup
  getDb();

  const app = express();
  const corsOrigin = process.env.CORS_ORIGIN || '*';

  app.use(
    cors({
      origin: corsOrigin === '*' ? true : corsOrigin.split(',').map((o) => o.trim()),
      exposedHeaders: ['X-Idempotent-Replay'],
    })
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(requestObserver);

  app.get('/api/health', (_req, res) => {
    res.status(200).json({
      status: 'ok',
      service: 'fieldops-resilience-api',
      uptimeSeconds: Math.round(process.uptime()),
      serverTimestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/incidents', incidentsRouter);

  app.use((_req, res) => {
    res.status(404).json({
      error: 'ROUTE_NOT_FOUND',
      message: 'El endpoint solicitado no existe en el servicio FieldOps API.',
    });
  });

  return app;
}
