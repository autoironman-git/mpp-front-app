-- MPP Front App: favorites + booking history tables.
-- Review before applying. Nothing here touches existing tables.
-- Apply with: psql "$SUPABASE_DATABASE_URL" -f db/2026-07-26-front-app-tables.sql

begin;

create table app.customer_favorite (
  customer_id   uuid not null references app.customer(id) on delete cascade,
  attraction_id uuid not null references mpp.attraction(id) on delete cascade,
  created_at    timestamptz not null default now(),
  primary key (customer_id, attraction_id)
);

alter table app.customer_favorite enable row level security;

create policy customer_favorite_owner on app.customer_favorite
  for all to authenticated
  using (customer_id = auth.uid())
  with check (customer_id = auth.uid());

grant select, insert, delete on app.customer_favorite to authenticated;

-- Booking history. Display fields denormalized so history stays readable
-- even if the pass/library rows later change or disappear.
create table app.customer_booking (
  id            uuid primary key default gen_random_uuid(),
  customer_id   uuid not null references app.customer(id) on delete cascade,
  attraction_id uuid references mpp.attraction(id) on delete set null,
  pass_id       uuid references mpp.pass(id) on delete set null,
  attraction_name text not null,
  offer_summary text,
  pass_form     text,
  library_name  text,
  branch_name   text,
  visit_date    date not null,
  booked_at     timestamptz not null default now()
);

alter table app.customer_booking enable row level security;

create policy customer_booking_owner on app.customer_booking
  for all to authenticated
  using (customer_id = auth.uid())
  with check (customer_id = auth.uid());

grant select, insert, delete on app.customer_booking to authenticated;

create index customer_booking_customer_idx
  on app.customer_booking (customer_id, booked_at desc);

commit;
