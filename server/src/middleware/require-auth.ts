import type { RequestHandler } from 'express';
import { createUserSupabaseClient, verifyAccessToken } from '../lib/supabase.js';

export const requireAuth: RequestHandler = async (request, response, next) => {
  const authorization = request.get('authorization');
  const match = authorization?.match(/^Bearer\s+(.+)$/i);

  if (!match) {
    response.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'A bearer access token is required.' } });
    return;
  }

  try {
    const accessToken = match[1];
    const user = await verifyAccessToken(accessToken);
    if (!user) {
      response.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'The access token is invalid or expired.' } });
      return;
    }
    request.user = user;
    request.accessToken = accessToken;
    request.userSupabase = createUserSupabaseClient(accessToken);
    next();
  } catch (error) {
    next(error);
  }
};
