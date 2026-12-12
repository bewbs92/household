create table public.cooked_recipes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  recipe_name text not null check (char_length(trim(recipe_name)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 1000),
  cuisine text not null check (char_length(trim(cuisine)) between 1 and 80),
  meal_category text not null check (meal_category in ('breakfast', 'lunch', 'dinner', 'snacks')),
  prep_minutes integer not null check (prep_minutes between 0 and 1440),
  cook_minutes integer not null check (cook_minutes between 0 and 1440),
  ingredients jsonb not null check (jsonb_typeof(ingredients) = 'array' and jsonb_array_length(ingredients) between 1 and 40),
  instructions jsonb not null check (jsonb_typeof(instructions) = 'array' and jsonb_array_length(instructions) between 1 and 30),
  cooked_at timestamptz not null default now(),
  rating smallint check (rating is null or rating between 1 and 5),
  feedback text check (feedback is null or char_length(feedback) <= 1000),
  modifications text check (modifications is null or char_length(modifications) <= 1000),
  created_at timestamptz not null default now()
);

create index cooked_recipes_user_cooked_at_idx on public.cooked_recipes (user_id, cooked_at desc);
create index cooked_recipes_user_cuisine_idx on public.cooked_recipes (user_id, cuisine);
create index cooked_recipes_user_category_idx on public.cooked_recipes (user_id, meal_category);

alter table public.cooked_recipes enable row level security;
revoke all on table public.cooked_recipes from anon, authenticated;
grant select, insert on table public.cooked_recipes to authenticated;

create policy "Users can read their own cooked recipes"
  on public.cooked_recipes for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can save their own cooked recipes"
  on public.cooked_recipes for insert to authenticated
  with check ((select auth.uid()) = user_id);

-- Empty preference signals are ready for a future settings flow; no AI personalization is applied.
create table public.user_recipe_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  preferred_cuisines text[] not null default '{}',
  preferred_ingredients text[] not null default '{}',
  avoided_ingredients text[] not null default '{}',
  taste_preferences text[] not null default '{}',
  updated_at timestamptz not null default now(),
  check (cardinality(preferred_cuisines) <= 30),
  check (cardinality(preferred_ingredients) <= 100),
  check (cardinality(avoided_ingredients) <= 100),
  check (cardinality(taste_preferences) <= 30)
);

alter table public.user_recipe_preferences enable row level security;
revoke all on table public.user_recipe_preferences from anon, authenticated;
grant select, insert, update on table public.user_recipe_preferences to authenticated;

create policy "Users can read their own recipe preferences"
  on public.user_recipe_preferences for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Users can create their own recipe preferences"
  on public.user_recipe_preferences for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Users can update their own recipe preferences"
  on public.user_recipe_preferences for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

insert into public.user_recipe_preferences (user_id)
select id from auth.users
on conflict (user_id) do nothing;
