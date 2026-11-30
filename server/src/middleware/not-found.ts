import type { Request, Response, NextFunction } from 'express';

export function notFoundHandler(request: Request, response: Response, _next: NextFunction) {
  response.status(404).json({
    error: {
      code: 'NOT_FOUND',
      message: `Route not found: ${request.method} ${request.originalUrl}`,
    },
  });
}
