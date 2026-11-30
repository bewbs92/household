import dotenv from 'dotenv';
import { resolve } from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const webpush = require('web-push') as typeof import('web-push');

dotenv.config({ path: resolve(process.cwd(), '.env') });

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseSecretKey = process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
const vapidPublicKey = process.env.VAPID_PUBLIC_KEY;
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY;
const vapidSubject = process.env.VAPID_SUBJECT;
const timezone = process.env.APP_TIMEZONE ?? 'Asia/Kolkata';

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

function addDays(isoDate: string, days: number) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function expiryText(expiryDate: string, today: string) {
  if (expiryDate === today) return 'expires today';
  return `expires in ${Math.round((Date.parse(`${expiryDate}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000)} days`;
}

async function main() {
  const today = dateInTimezone(new Date(), timezone);
  const lastReminderDate = addDays(today, 2);
  const { data: products, error: productError } = await supabase
    .from('products')
    .select('id,user_id,name,expiry_date')
    .eq('status', 'active')
    .gte('expiry_date', today)
    .lte('expiry_date', lastReminderDate);
  if (productError) throw productError;

  let sent = 0;
  let skipped = 0;
  let removedSubscriptions = 0;
  let failures = 0;

  for (const product of products ?? []) {
    const { data: subscriptions, error: subscriptionError } = await supabase
      .from('push_subscriptions')
      .select('id,endpoint,p256dh,auth,user_id')
      .eq('user_id', product.user_id);
    if (subscriptionError) throw subscriptionError;

    for (const subscription of subscriptions ?? []) {
      const { data: priorSend, error: historyError } = await supabase
        .from('push_notification_log')
        .select('id')
        .eq('subscription_id', subscription.id)
        .eq('product_id', product.id)
        .eq('expiry_date', product.expiry_date)
        .maybeSingle();
      if (historyError) throw historyError;
      if (priorSend) { skipped += 1; continue; }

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
        sent += 1;
      } catch (error) {
        const statusCode = (error as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          const { error: deleteError } = await supabase.from('push_subscriptions').delete().eq('id', subscription.id);
          if (deleteError) throw deleteError;
          removedSubscriptions += 1;
          continue;
        }
        failures += 1;
        console.error(`Push failed for product ${product.id}, subscription ${subscription.id}:`, error);
      }
    }
  }

  console.log(`Expiry reminder run complete. Sent: ${sent}; already sent: ${skipped}; expired subscriptions removed: ${removedSubscriptions}; failed: ${failures}.`);
  if (failures > 0) process.exitCode = 1;
}

main().catch(error => {
  console.error('Expiry reminder job failed:', error);
  process.exitCode = 1;
});
