import type { Request, Response } from 'express';

export function getApiInfo(_request: Request, response: Response) {
  response.status(200).json({
    data: {
      name: 'Food Expiry Tracker API',
      version: 'v1',
      status: 'available',
    },
  });
}
