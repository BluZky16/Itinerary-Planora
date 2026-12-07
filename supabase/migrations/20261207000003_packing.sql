-- v2: packing list per trip. Everyone on the trip (owner and members) can add, tick and remove.
create table public.packing_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.trips (id) on delete cascade,
  label text not null check (length(trim(label)) between 1 and 200),
  packed boolean not null default false,
  created_at timestamptz not null default now()
);
create index packing_items_trip_id_idx on public.packing_items (trip_id);

alter table public.packing_items enable row level security;

create policy "packing of my trips" on public.packing_items
  for all to authenticated
  using (public.can_use_trip(trip_id))
  with check (public.can_use_trip(trip_id));
