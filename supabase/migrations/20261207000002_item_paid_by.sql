-- v2: expense split. Who paid for an item; the app splits paid amounts equally between the trip's people.
-- Items' RLS (can_use_day) already covers this column: owner and members can set it.
-- Not checked against trip_people: a payer who is not (or no longer) on the trip is left out of the split.
alter table public.items
  add column paid_by uuid references public.profiles (id) on delete set null;
