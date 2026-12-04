import { Request, Response, NextFunction } from 'express';
import { ZodError, ZodType } from 'zod';
import { BadRequestError } from '../../domain/errors/domain.error';

export interface RequestValidationSchemas {
  body?: ZodType<any>;
  query?: ZodType<any>;
  params?: ZodType<any>;
}

function formatZodError(err: ZodError): string {
  const firstIssue = err.issues[0];
  if (!firstIssue) {
    return 'Invalid request payload';
  }
  return firstIssue.message || 'Invalid request payload';
}

/**
 * Reusable Express validation middleware powered by Zod.
 * Maps validation errors to BadRequestError (HTTP 400) matching API error conventions.
 */
export function validateRequest(schemas: RequestValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.params) {
        const parsedParams = schemas.params.parse(req.params);
        Object.assign(req.params, parsedParams);
      }

      if (schemas.query) {
        const parsedQuery = schemas.query.parse(req.query);
        Object.assign(req.query, parsedQuery);
      }

      if (schemas.body) {
        req.body = schemas.body.parse(req.body ?? {});
      }

      next();
    } catch (error) {
      if (error instanceof ZodError) {
        return next(new BadRequestError(formatZodError(error)));
      }
      return next(error);
    }
  };
}

export const validateBody = (schema: ZodType<any>) => validateRequest({ body: schema });
export const validateQuery = (schema: ZodType<any>) => validateRequest({ query: schema });
export const validateParams = (schema: ZodType<any>) => validateRequest({ params: schema });
