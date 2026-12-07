-- Before running this SQL:
-- 1. Enable pg_cron, pg_net, and Vault in the Supabase Dashboard.
-- 2. Store these two secrets in Vault:
--      vercel_app_url       e.g. https://your-app.vercel.app (no trailing slash)
--      reminder_cron_secret same value as Vercel's REMINDER_CRON_SECRET

select cron.schedule(
  'pantrykeeper-expiry-reminders',
  '*/5 * * * *',
  $$
    select net.http_post(
      url := (
        select decrypted_secret
        from vault.decrypted_secrets
        where name = 'vercel_app_url'
      ) || '/api/internal/run-reminders',
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'reminder_cron_secret'
        )
      ),
      body := '{}'::jsonb,
      timeout_milliseconds := 120000
    );
  $$
);
