import { Request } from 'express';
import { JwtService } from '../../infrastructure/security/jwt.service';
import { UnauthorizedError } from '../../domain/errors/domain.error';

/**
 * Extracts verified authenticated userId from req.authUser or Authorization Bearer JWT.
 * Never trusts client-supplied userId in request body or query parameters.
 */
export function extractOptionalUserId(req: Request): number | undefined {
  if (req.authUser?.id && Number.isInteger(req.authUser.id) && req.authUser.id > 0) {
    return req.authUser.id;
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (!token) return undefined;
    try {
      const decoded = JwtService.verifyToken<{ userId?: number; id?: number }>(token);
      const tokenId = Number(decoded?.userId ?? decoded?.id);
      if (Number.isInteger(tokenId) && tokenId > 0) {
        return tokenId;
      }
    } catch {
      return undefined;
    }
  }

  return undefined;
}

/**
 * Returns the authenticated user's numeric ID or throws 401 UnauthorizedError.
 */
export function requireAuthenticatedUserId(req: Request): number {
  const userId = extractOptionalUserId(req);
  if (!userId) {
    throw new UnauthorizedError('Authentication required');
  }
  return userId;
}
