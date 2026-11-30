import type { Request, Response, NextFunction } from 'express';

export async function savePushSubscription(request: Request, response: Response, next: NextFunction) {
  const payload: unknown = request.body;
  if (!payload || typeof payload !== 'object') {
    response.status(400).json({ error: { code: 'INVALID_SUBSCRIPTION', message: 'A push subscription object is required.' } });
    return;
  }
  const subscription = payload as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  let endpointUrl: URL;
  try { endpointUrl = new URL(String(subscription.endpoint ?? '')); }
  catch {
    response.status(400).json({ error: { code: 'INVALID_SUBSCRIPTION', message: 'Subscription endpoint must be a valid HTTPS URL.' } });
    return;
  }
  if (endpointUrl.protocol !== 'https:' || endpointUrl.href.length > 2048 ||
      typeof subscription.keys?.p256dh !== 'string' || subscription.keys.p256dh.length < 40 ||
      typeof subscription.keys?.auth !== 'string' || subscription.keys.auth.length < 16) {
    response.status(400).json({ error: { code: 'INVALID_SUBSCRIPTION', message: 'Subscription endpoint or encryption keys are invalid.' } });
    return;
  }
  try {
    const { error } = await request.userSupabase!.from('push_subscriptions').upsert({
      user_id: request.user!.id,
      endpoint: endpointUrl.href,
      p256dh: subscription.keys.p256dh,
      auth: subscription.keys.auth,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'endpoint' });
    if (error) return next(error);
    response.status(204).end();
  } catch (error) { next(error); }
}

export async function removePushSubscription(request: Request, response: Response, next: NextFunction) {
  const endpoint = request.body?.endpoint;
  if (typeof endpoint !== 'string' || endpoint.length > 2048) {
    response.status(400).json({ error: { code: 'INVALID_SUBSCRIPTION', message: 'A valid subscription endpoint is required.' } });
    return;
  }
  try {
    const { error } = await request.userSupabase!.from('push_subscriptions').delete().eq('endpoint', endpoint);
    if (error) return next(error);
    response.status(204).end();
  } catch (error) { next(error); }
}
