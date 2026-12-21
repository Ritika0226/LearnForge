import { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { forbidden } from '../utils/errors.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function originCheck(req: Request, _res: Response, next: NextFunction): void {
  if (env.isTest || SAFE_METHODS.has(req.method)) {
    next();
    return;
  }

  const origin = req.headers.origin;
  const referer = req.headers.referer;

  if (!origin && !referer) {
    // Allow non-browser API clients (curl, supertest) when no origin/referer is sent
    next();
    return;
  }

  const source = origin ?? referer ?? '';
  const allowed = env.allowedOrigins.some((allowedOrigin) => source.startsWith(allowedOrigin));
  if (!allowed) {
    next(forbidden('Cross-origin request blocked'));
    return;
  }
  next();
}
