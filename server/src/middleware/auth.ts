import type { RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { jwtSecret } from '../config.js';
import { HttpError } from './errors.js';

export const requireAuth: RequestHandler = (request, _response, next) => {
  const authorization = request.header('authorization');
  const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) {
    next(new HttpError(401, 'Sign in to continue.'));
    return;
  }

  try {
    const payload = jwt.verify(token, jwtSecret(), {
      algorithms: ['HS256'],
      issuer: 'selftrackr',
    });
    if (typeof payload === 'string' || !payload.sub) {
      throw new Error('Token has no subject.');
    }
    request.userId = payload.sub;
    next();
  } catch {
    next(new HttpError(401, 'Your session is invalid or expired.'));
  }
};
