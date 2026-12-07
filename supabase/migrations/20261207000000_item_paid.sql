-- v2: what was actually paid for an item, next to the planned cost. Same currency as the trip.
-- The existing items policy covers the new column; get_shared_trip lists its fields one by one, so it stays private.
alter table public.items add column paid numeric check (paid >= 0);
