 import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { pinoHttp } from 'pino-http';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { pingDb } from './db/pool.js';
import { generalLimiter } from './middleware/rateLimit.js';
import { originCheck } from './middleware/originCheck.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';

import authRoutes from './routes/auth.js';
import coursesRoutes from './routes/courses.js';
import materialsRoutes from './routes/materials.js';
import quizzesRoutes from './routes/quizzes.js';
import questionsRoutes from './routes/questions.js';
import attemptsRoutes from './routes/attempts.js';
import analyticsRoutes from './routes/analytics.js';
import chatRoutes from './routes/chat.js';
import flashcardsRoutes from './routes/flashcards.js';
import announcementsRoutes from './routes/announcements.js';
import adminRoutes from './routes/admin.js';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          connectSrc: ["'self'", ...env.allowedOrigins],
        },
      },
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin || env.allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error('Not allowed by CORS'));
        }
      },
      credentials: true,
    })
  );

  app.use(cookieParser());
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));

  if (!env.isTest) {
    app.use(pinoHttp({ logger }));
  }

  app.use(generalLimiter);
  app.use(originCheck);

  // Health check with DB ping
  app.get('/api/health', async (_req, res) => {
    const dbOk = await pingDb();
    res.status(dbOk ? 200 : 503).json({
      status: dbOk ? 'ok' : 'degraded',
      db: dbOk ? 'connected' : 'disconnected',
      mockAi: env.MOCK_AI,
      timestamp: new Date().toISOString(),
    });
  });

  // API Routes
  app.use('/api/auth', authRoutes);
  app.use('/api/courses', coursesRoutes);
  app.use('/api', materialsRoutes);
  app.use('/api', quizzesRoutes);
  app.use('/api', questionsRoutes);
  app.use('/api', attemptsRoutes);
  app.use('/api', analyticsRoutes);
  app.use('/api', chatRoutes);
  app.use('/api', flashcardsRoutes);
  app.use('/api', announcementsRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
