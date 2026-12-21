export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(statusCode: number, message: string, code = 'ERROR', details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }
}

export const badRequest = (msg: string, details?: unknown) =>
  new AppError(400, msg, 'BAD_REQUEST', details);
export const unauthorized = (msg = 'Authentication required') =>
  new AppError(401, msg, 'UNAUTHORIZED');
export const forbidden = (msg = 'Access denied') =>
  new AppError(403, msg, 'FORBIDDEN');
export const notFound = (msg = 'Resource not found') =>
  new AppError(404, msg, 'NOT_FOUND');
export const conflict = (msg: string) =>
  new AppError(409, msg, 'CONFLICT');
export const tooManyRequests = (msg = 'Too many requests') =>
  new AppError(429, msg, 'RATE_LIMITED');
export const serviceUnavailable = (msg: string) =>
  new AppError(503, msg, 'SERVICE_UNAVAILABLE');
