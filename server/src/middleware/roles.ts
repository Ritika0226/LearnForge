import { Request, Response, NextFunction } from 'express';
import { UserRole } from '../utils/crypto.js';
import { forbidden, unauthorized } from '../utils/errors.js';

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(unauthorized());
      return;
    }
    if (!allowedRoles.includes(req.user.role)) {
      next(forbidden('Insufficient permissions for this action'));
      return;
    }
    next();
  };
}
