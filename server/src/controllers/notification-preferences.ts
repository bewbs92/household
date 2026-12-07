import type { Request, Response, NextFunction } from 'express';

type Preferences = { reminder_time: string; timezone: string };
const DEFAULT_TIMEZONE = 'Asia/Kolkata';

function validTimezone(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 1 || value.length > 100) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: value }).format(); return true; }
  catch { return false; }
}

function validReminderTime(value: unknown): value is string {
  if (typeof value !== 'string' || !/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return false;
  return true;
}

async function readPreferences(request: Request) {
  return request.userSupabase!
    .from('user_notification_preferences')
    .select('reminder_time,timezone')
    .eq('user_id', request.user!.id)
    .maybeSingle();
}

export async function getNotificationPreferences(request: Request, response: Response, next: NextFunction) {
  try {
    const { data, error } = await readPreferences(request);
    if (error) return next(error);
    if (data) {
      const requestedTimezone = request.get('x-time-zone');
      if (validTimezone(requestedTimezone) && requestedTimezone !== data.timezone) {
        const { data: updated, error: timezoneError } = await request.userSupabase!
          .from('user_notification_preferences')
          .update({ timezone: requestedTimezone, updated_at: new Date().toISOString() })
          .eq('user_id', request.user!.id)
          .select('reminder_time,timezone')
          .single();
        if (timezoneError) return next(timezoneError);
        response.json({ data: updated });
        return;
      }
      response.json({ data: { reminder_time: data.reminder_time, timezone: data.timezone } });
      return;
    }

    const requestedTimezone = request.get('x-time-zone');
    const timezone = validTimezone(requestedTimezone) ? requestedTimezone : DEFAULT_TIMEZONE;
    const { data: created, error: insertError } = await request.userSupabase!
      .from('user_notification_preferences')
      .insert({ user_id: request.user!.id, reminder_time: '09:00', timezone })
      .select('reminder_time,timezone')
      .single();
    if (insertError) {
      if (insertError.code === '23505') {
        const retry = await readPreferences(request);
        if (retry.error) return next(retry.error);
        if (retry.data) { response.json({ data: retry.data }); return; }
      }
      return next(insertError);
    }
    response.json({ data: created });
  } catch (error) { next(error); }
}

export async function updateNotificationPreferences(request: Request, response: Response, next: NextFunction) {
  const body = request.body as Partial<Preferences> | null;
  if (!body || typeof body !== 'object' || Object.keys(body).some(key => !['reminder_time', 'timezone'].includes(key)) ||
      !validReminderTime(body.reminder_time) || !validTimezone(body.timezone)) {
    response.status(400).json({ error: { code: 'INVALID_NOTIFICATION_PREFERENCES', message: 'Choose a valid reminder time and IANA time zone.' } });
    return;
  }
  try {
    const { data, error } = await request.userSupabase!
      .from('user_notification_preferences')
      .upsert({
        user_id: request.user!.id,
        reminder_time: body.reminder_time,
        timezone: body.timezone,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' })
      .select('reminder_time,timezone')
      .single();
    if (error) return next(error);
    response.json({ data });
  } catch (error) { next(error); }
}
