import { Request, Response, NextFunction } from 'express';
import { TokenExpiredError } from 'jsonwebtoken';
import { JwtService } from '../../infrastructure/security/jwt.service';
import { UnauthorizedError } from '../../domain/errors/domain.error';

export interface AuthenticatedUser {
  id: number;
  userId: number;
  email?: string;
}

declare global {
  namespace Express {
    interface Request {
      authUser?: AuthenticatedUser;
    }
  }
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string') {
    return null;
  }
  const [scheme, ...rest] = header.trim().split(/\s+/);
  if (!scheme || scheme.toLowerCase() !== 'bearer') {
    return null;
  }
  const token = rest.join(' ').trim();
  return token.length > 0 ? token : null;
}

function verifyAndBuildUser(token: string): AuthenticatedUser {
  const decoded = JwtService.verifyToken<{
    userId?: number | string;
    id?: number | string;
    email?: string;
  }>(token);

  const numericId = Number(decoded?.userId ?? decoded?.id);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new UnauthorizedError('Invalid authentication token payload');
  }

  return {
    id: numericId,
    userId: numericId,
    email: typeof decoded.email === 'string' ? decoded.email : undefined,
  };
}

/**
 * Enforces valid Bearer JWT authentication on protected endpoints.
 * Rejects missing, malformed, invalid, or expired tokens with 401 Unauthorized.
 */
export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    return next(new UnauthorizedError('Authentication token is required'));
  }

  try {
    req.authUser = verifyAndBuildUser(token);
    return next();
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      return next(err);
    }
    if (err instanceof TokenExpiredError) {
      return next(new UnauthorizedError('Authentication token has expired'));
    }
    return next(new UnauthorizedError('Invalid authentication token'));
  }
}

/**
 * Populates req.authUser if a valid Bearer JWT is supplied.
 * Allows unauthenticated requests through cleanly without trusting client userId fields.
 */
export function optionalAuth(req: Request, _res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    return next();
  }

  try {
    req.authUser = verifyAndBuildUser(token);
  } catch {
    req.authUser = undefined;
  }

  return next();
}
