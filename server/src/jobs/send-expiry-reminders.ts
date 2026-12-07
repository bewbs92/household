import dotenv from 'dotenv';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof import('web-push');

dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
const vapidPublicKey = process.env.VAPID_PUBLIC_KEY;
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY;
const vapidSubject = process.env.VAPID_SUBJECT;
const defaultTimezone = process.env.APP_TIMEZONE ?? 'Asia/Kolkata';

if (!supabaseUrl || !supabaseSecretKey || !vapidPublicKey || !vapidPrivateKey || !vapidSubject) {
  throw new Error('Set SUPABASE_URL, SUPABASE_SECRET_KEY, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, and VAPID_SUBJECT.');
}

webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
const supabase = createClient(supabaseUrl, supabaseSecretKey, {
  auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
});

function dateInTimezone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find(value => value.type === type)!.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function timeInTimezone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const part = (type: string) => parts.find(value => value.type === type)!.value;
  return `${part('hour')}:${part('minute')}`;
}

function addDays(isoDate: string, days: number) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function expiryText(expiryDate: string, today: string) {
  if (expiryDate === today) return 'expires today';
  return `expires in ${Math.round((Date.parse(`${expiryDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000)} days`;
}

type Counts = { sent: number; skipped: number; removed: number; failed: number };

async function sendRemindersForUser(userId: string, today: string): Promise<Counts> {
  const counts: Counts = { sent: 0, skipped: 0, removed: 0, failed: 0 };
  const lastReminderDate = addDays(today, 2);
  const { data: products, error: productError } = await supabase
    .from('products')
    .select('id,user_id,name,expiry_date')
    .eq('user_id', userId)
    .eq('status', 'active')
    .gte('expiry_date', today)
    .lte('expiry_date', lastReminderDate);
  if (productError) throw productError;

  const { data: subscriptions, error: subscriptionError } = await supabase
    .from('push_subscriptions')
    .select('id,endpoint,p256dh,auth')
    .eq('user_id', userId);
  if (subscriptionError) throw subscriptionError;

  for (const product of products ?? []) {
    for (const subscription of subscriptions ?? []) {
      const { data: priorSend, error: historyError } = await supabase
        .from('push_notification_log')
        .select('id')
        .eq('subscription_id', subscription.id)
        .eq('product_id', product.id)
        .eq('expiry_date', product.expiry_date)
        .maybeSingle();
      if (historyError) throw historyError;
      if (priorSend) { counts.skipped += 1; continue; }

      const pushSubscription = {
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      };
      const daysToExpiry = Math.round((Date.parse(`${product.expiry_date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
      const payload = JSON.stringify({
        title: 'Food expiry reminder',
        body: `${product.name} ${expiryText(product.expiry_date, today)}.`,
        tag: `expiry-${product.id}-${product.expiry_date}`,
        url: '/',
      });

      try {
        await webpush.sendNotification(pushSubscription, payload, { TTL: 60 * 60 * 24, urgency: daysToExpiry === 0 ? 'high' : 'normal' });
        const { error: logError } = await supabase.from('push_notification_log').insert({
          user_id: product.user_id,
          product_id: product.id,
          expiry_date: product.expiry_date,
          subscription_id: subscription.id,
        });
        if (logError) throw logError;
        counts.sent += 1;
      } catch (error) {
        const statusCode = (error as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          const { error: deleteError } = await supabase.from('push_subscriptions').delete().eq('id', subscription.id);
          if (deleteError) throw deleteError;
          counts.removed += 1;
          continue;
        }
        counts.failed += 1;
        console.error(`Push failed for product ${product.id}, subscription ${subscription.id}:`, error);
      }
    }
  }
  return counts;
}

export async function sendExpiryReminders() {
  const now = new Date();
  const { data: preferences, error: preferencesError } = await supabase
    .from('user_notification_preferences')
    .select('user_id,reminder_time,timezone');
  if (preferencesError) throw preferencesError;

  const totals: Counts = { sent: 0, skipped: 0, removed: 0, failed: 0 };
  let notDue = 0;
  let alreadyCompleted = 0;

  for (const preference of preferences ?? []) {
    let today: string;
    let localTime: string;
    try {
      today = dateInTimezone(now, preference.timezone || defaultTimezone);
      localTime = timeInTimezone(now, preference.timezone || defaultTimezone);
    } catch (error) {
      totals.failed += 1;
      console.error(`Invalid notification timezone for user ${preference.user_id}:`, error);
      continue;
    }

    if (localTime < preference.reminder_time.slice(0, 5)) { notDue += 1; continue; }

    const { data: previousRun, error: previousRunError } = await supabase
      .from('push_reminder_runs')
      .select('user_id')
      .eq('user_id', preference.user_id)
      .eq('local_date', today)
      .maybeSingle();
    if (previousRunError) throw previousRunError;
    if (previousRun) { alreadyCompleted += 1; continue; }

    try {
      const counts = await sendRemindersForUser(preference.user_id, today);
      totals.sent += counts.sent;
      totals.skipped += counts.skipped;
      totals.removed += counts.removed;
      totals.failed += counts.failed;

      if (counts.failed === 0) {
        const { error: runLogError } = await supabase.from('push_reminder_runs').insert({
          user_id: preference.user_id,
          local_date: today,
        });
        if (runLogError && runLogError.code !== '23505') throw runLogError;
        if (runLogError?.code === '23505') alreadyCompleted += 1;
      }
    } catch (error) {
      totals.failed += 1;
      console.error(`Reminder run failed for user ${preference.user_id}:`, error);
    }
  }

  console.log(`Expiry reminder run complete. Sent: ${totals.sent}; already sent: ${totals.skipped}; expired subscriptions removed: ${totals.removed}; failed: ${totals.failed}; users not yet due: ${notDue}; users already handled today: ${alreadyCompleted}.`);
  return { ...totals, notDue, alreadyCompleted };
}

async function main() {
  const result = await sendExpiryReminders();
  if (result.failed > 0) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  main().catch(error => {
    console.error('Expiry reminder job failed:', error);
    process.exitCode = 1;
  });
}
