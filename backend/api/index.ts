import { ExpressAdapter } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import express, { Request, Response } from 'express';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

const server = express();
let initPromise: Promise<void> | null = null;

async function ensureInitialized(): Promise<void> {
  if (!initPromise) {
    initPromise = (async () => {
      const app = await NestFactory.create(AppModule, new ExpressAdapter(server), {
        bodyParser: false,
        logger: ['error', 'warn', 'log'],
      });
      configureApp(app);
      await app.init();
    })();
  }
  return initPromise;
}

export default async function handler(req: Request, res: Response): Promise<void> {
  if (req.url === '/favicon.ico') {
    res.status(204).end();
    return;
  }
  await ensureInitialized();
  if (req.url === '/' || req.url === '') {
    res.status(200).json({ status: 'ok', service: 'gestion-api', health: '/api/health' });
    return;
  }
  // Vercel @vercel/node pre-parses req.body; mark _body so express.json() skips re-reading the stream
  if (req.body !== undefined) {
    (req as Request & { _body?: boolean })._body = true;
  }
  server(req, res);
}
