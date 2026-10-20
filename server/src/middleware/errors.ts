import type { ErrorRequestHandler, NextFunction, Request, RequestHandler, Response } from 'express';
import { ZodError, type ZodType } from 'zod';

export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function asyncHandler(
  handler: (request: Request, response: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (request, response, next) => {
    void handler(request, response, next).catch(next);
  };
}

export function parseBody<T>(schema: ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw new HttpError(400, 'Invalid request body', result.error.flatten());
  }
  return result.data;
}

export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof SyntaxError && 'status' in error && error.status === 400) {
    response.status(400).json({ error: 'Request body must be valid JSON.' });
    return;
  }

  if (error instanceof ZodError) {
    response.status(400).json({ error: 'Invalid request data.', details: error.flatten() });
    return;
  }

  if (error instanceof HttpError) {
    response.status(error.status).json({ error: error.message, details: error.details });
    return;
  }

  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = String(error.code);
    if (code === '23505') {
      response.status(409).json({ error: 'A record with that email or username already exists.' });
      return;
    }
    if (code === '23503' || code === '23514' || code === '22P02') {
      response.status(400).json({ error: 'The request contains invalid data.' });
      return;
    }
  }

  console.error(error);
  response.status(500).json({ error: 'Internal server error.' });
};
