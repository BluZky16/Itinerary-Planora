-- v2: collaborators. The owner shares an invite link; whoever opens it while signed in becomes a member.
-- Members read the trip and its days and fully edit its items (add, edit, delete, move).
-- Trip details, dates, deleting, the share link and invites stay with the owner.

create table public.trip_members (
  trip_id uuid not null references public.trips (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
create index trip_members_user_id_idx on public.trip_members (user_id);

-- Kept apart from trips so members, who can read the trip row, never see the invite token.
create table public.trip_invites (
  trip_id uuid primary key references public.trips (id) on delete cascade,
  -- gen_random_uuid() is a secure random value (122 bits), so the token cannot be guessed.
  token text not null unique default replace(gen_random_uuid()::text, '-', '')
);

alter table public.trip_members enable row level security;
alter table public.trip_invites enable row level security;

-- Security definer so policies can ask "may I use this trip?" without querying trip_members
-- under its own policy (which would recurse). Only ever answers for the caller.
create function public.can_use_trip(p_trip_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.trips t where t.id = p_trip_id and t.owner_id = (select auth.uid()))
      or exists (select 1 from public.trip_members m where m.trip_id = p_trip_id and m.user_id = (select auth.uid()));
$$;

create function public.can_use_day(p_day_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.can_use_trip((select d.trip_id from public.days d where d.id = p_day_id));
$$;

revoke execute on function public.can_use_trip(uuid) from public, anon;
revoke execute on function public.can_use_day(uuid) from public, anon;
grant execute on function public.can_use_trip(uuid) to authenticated;
grant execute on function public.can_use_day(uuid) to authenticated;

-- Members read trips and days; "own trips" / "days of own trips" still give the owner everything.
create policy "members read trips" on public.trips
  for select to authenticated
  using (public.can_use_trip(id));

create policy "members read days" on public.days
  for select to authenticated
  using (public.can_use_trip(trip_id));

drop policy "items of own trips" on public.items;
create policy "items of my trips" on public.items
  for all to authenticated
  using (public.can_use_day(day_id))
  with check (public.can_use_day(day_id));

-- Everyone on a trip sees who else is on it. Rows are added only by join_trip.
create policy "see members of my trips" on public.trip_members
  for select to authenticated
  using (public.can_use_trip(trip_id));

-- The owner removes anyone; a member can leave.
create policy "owner removes, member leaves" on public.trip_members
  for delete to authenticated
  using (user_id = (select auth.uid())
         or exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())));

create policy "owner manages invite" on public.trip_invites
  for all to authenticated
  using (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.trips t where t.id = trip_id and t.owner_id = (select auth.uid())));

-- Opens an invite: adds the caller as a member and returns the trip id. Security definer because the
-- caller cannot read the invite or the trip yet; it only acts on the one trip whose token matches.
create function public.join_trip(p_token text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_trip uuid;
begin
  if (select auth.uid()) is null then
    raise exception 'Sign in to join a trip.';
  end if;
  select trip_id into v_trip from public.trip_invites where token = p_token;
  if v_trip is null then
    raise exception 'This invite link is not valid any more.';
  end if;
  insert into public.trip_members (trip_id, user_id)
  select v_trip, (select auth.uid())
  where not exists (select 1 from public.trips t where t.id = v_trip and t.owner_id = (select auth.uid()))
  on conflict do nothing;
  return v_trip;
end;
$$;

-- Owner and members with their emails (null for guests), for the people list. Only for people on the trip.
create function public.trip_people(p_trip_id uuid) returns table (user_id uuid, email text, is_owner boolean)
language sql stable security definer set search_path = '' as $$
  select u.id, u.email::text, u.id = t.owner_id
  from public.trips t
  join auth.users u on u.id = t.owner_id
    or u.id in (select m.user_id from public.trip_members m where m.trip_id = t.id)
  where t.id = p_trip_id and public.can_use_trip(p_trip_id)
  order by u.id = t.owner_id desc, u.email;
$$;

revoke execute on function public.join_trip(text) from public, anon;
revoke execute on function public.trip_people(uuid) from public, anon;
grant execute on function public.join_trip(text) to authenticated;
grant execute on function public.trip_people(uuid) to authenticated;
