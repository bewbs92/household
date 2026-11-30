alter table public.push_notification_log
  drop constraint push_notification_log_user_id_product_id_expiry_date_key;

alter table public.push_notification_log
  add column subscription_id uuid references public.push_subscriptions (id) on delete cascade;

create unique index push_notification_log_subscription_product_expiry_key
  on public.push_notification_log (subscription_id, product_id, expiry_date);
