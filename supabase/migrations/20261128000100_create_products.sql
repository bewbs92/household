create extension if not exists pgcrypto;

create table public.products (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 120),
  category text not null check (char_length(trim(category)) between 1 and 60),
  quantity_grams numeric(10, 2) not null check (quantity_grams > 0),
  purchase_date date not null,
  expiry_date date not null,
  notes text check (notes is null or char_length(notes) <= 1000),
  status text not null default 'active' check (status in ('active', 'consumed', 'discarded')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint products_expiry_after_purchase check (expiry_date >= purchase_date)
);

create index products_user_id_idx on public.products (user_id);
create index products_user_status_expiry_idx on public.products (user_id, status, expiry_date);

alter table public.products enable row level security;
revoke all on table public.products from anon, authenticated;
grant select, insert, update, delete on table public.products to authenticated;

create policy "Users can read their own products"
  on public.products for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can create their own products"
  on public.products for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own products"
  on public.products for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Users can delete their own products"
  on public.products for delete to authenticated
  using ((select auth.uid()) = user_id);
