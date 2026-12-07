import { timingSafeEqual } from 'node:crypto';
import { Router } from 'express';

export const internalRemindersRouter = Router();

internalRemindersRouter.post('/run-reminders', async (request, response, next) => {
  const expectedSecret = process.env.REMINDER_CRON_SECRET;
  if (!expectedSecret) {
    response.status(503).json({ error: { code: 'REMINDER_CRON_NOT_CONFIGURED', message: 'Reminder scheduler is not configured.' } });
    return;
  }

  const token = request.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1] ?? '';
  const expected = Buffer.from(expectedSecret);
  const received = Buffer.from(token);
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    response.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid scheduler authorization.' } });
    return;
  }

  try {
    const { sendExpiryReminders } = await import('../jobs/send-expiry-reminders.js');
    const result = await sendExpiryReminders();
    response.status(result.failed > 0 ? 503 : 200).json({ data: result });
  } catch (error) { next(error); }
});
