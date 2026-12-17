-- Keep the legacy grams column for older clients and existing integrations.
-- New writes use quantity_amount + quantity_unit; grams mirrors g values only.
alter table public.products
  add column quantity_amount numeric(10, 2),
  add column quantity_unit text not null default 'g';

update public.products
set quantity_amount = quantity_grams,
    quantity_unit = 'g';

alter table public.products
  alter column quantity_amount set not null,
  alter column quantity_grams drop not null,
  drop constraint products_quantity_grams_check,
  add constraint products_quantity_amount_positive check (quantity_amount > 0),
  add constraint products_quantity_unit_valid check (quantity_unit in ('g', 'ml', 'pcs')),
  add constraint products_legacy_grams_consistent check (
    (quantity_unit = 'g' and quantity_grams = quantity_amount)
    or (quantity_unit in ('ml', 'pcs') and quantity_grams is null)
  );

comment on column public.products.quantity_amount is 'Product amount in the unit recorded by quantity_unit.';
comment on column public.products.quantity_unit is 'Amount unit: g (grams), ml (millilitres), or pcs (pieces).';
comment on column public.products.quantity_grams is 'Legacy compatibility field; mirrors quantity_amount for g items and is null otherwise.';
