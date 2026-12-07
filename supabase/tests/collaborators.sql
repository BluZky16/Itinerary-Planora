-- v2 test. Run in the Supabase SQL editor after 20261207000001_collaborators.sql.
-- A owns a trip and invites B. C is a stranger. Checks what each can read and change, then rolls back.
-- Shows one row "collaborators tests passed" on success; any failure raises an error.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@collab-test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@collab-test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@collab-test.local');

-- A: trip with one item, then an invite
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;

insert into public.trips (id, title, start_date, end_date)
  values ('10000000-0000-0000-0000-000000000001', 'Team trip', '2026-12-01', '2026-12-02');

do $$
declare tok text;
begin
  insert into public.items (day_id, position, type, title)
    select id, 0, 'other', 'A item' from public.days where date = '2026-12-01';
  insert into public.trip_invites (trip_id) values ('10000000-0000-0000-0000-000000000001') returning token into tok;
  assert length(tok) = 32, 'invite token should be 32 characters';
  perform set_config('test.token', tok, true);
  -- joining your own trip changes nothing
  assert public.join_trip(tok) = '10000000-0000-0000-0000-000000000001', 'owner join returns the trip';
  assert (select count(*) from public.trip_members) = 0, 'owner is not added as a member';
end $$;

-- C (no invite) sees nothing and cannot join with a wrong token
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
set local role authenticated;

do $$
begin
  assert (select count(*) from public.trips) = 0, 'C must not see the trip';
  assert (select count(*) from public.items) = 0, 'C must not see items';
  assert (select count(*) from public.trip_invites) = 0, 'C must not see invites';
  assert (select count(*) from public.trip_people('10000000-0000-0000-0000-000000000001')) = 0, 'C must not list people';
  begin
    perform public.join_trip('wrong-token');
    raise exception 'C joined with a wrong token';
  exception when raise_exception then
    if sqlerrm = 'C joined with a wrong token' then raise; end if;
  end;
end $$;

-- B joins with the token
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
set local role authenticated;

do $$
declare
  n int;
  d1 uuid;
  i_b uuid;
begin
  assert public.join_trip(current_setting('test.token')) = '10000000-0000-0000-0000-000000000001', 'B joins';
  perform public.join_trip(current_setting('test.token')); -- joining twice is harmless
  assert (select count(*) from public.trip_members) = 1, 'B is one member';

  -- reads trip, days, items, people; not the invite
  assert (select count(*) from public.trips) = 1, 'B sees the trip';
  assert (select count(*) from public.days) = 2, 'B sees the days';
  assert (select count(*) from public.items) = 1, 'B sees the item';
  assert (select count(*) from public.trip_invites) = 0, 'B must not see the invite token';
  assert (select count(*) from public.trip_people('10000000-0000-0000-0000-000000000001')) = 2, 'B lists A and B';
  assert (select email from public.trip_people('10000000-0000-0000-0000-000000000001') where is_owner) = 'a@collab-test.local',
    'owner comes with its email';

  -- edits items: add, update, move, delete
  select id into d1 from public.days where date = '2026-12-01';
  insert into public.items (day_id, position, type, title) values (d1, 1, 'other', 'B item') returning id into i_b;
  update public.items set title = 'A item (edited by B)' where title = 'A item';
  get diagnostics n = row_count;
  assert n = 1, 'B can edit items';
  update public.items set paid_by = '00000000-0000-0000-0000-00000000000b' where title = 'A item (edited by B)';
  get diagnostics n = row_count;
  assert n = 1, 'B can set who paid (expense split)';
  perform public.move_item(i_b, d1, 0);
  assert (select position from public.items where id = i_b) = 0, 'B can move items';
  delete from public.items where id = i_b;
  get diagnostics n = row_count;
  assert n = 1, 'B can delete items';

  -- cannot change the trip, its days or invites, or add members
  update public.trips set title = 'hacked', owner_id = '00000000-0000-0000-0000-00000000000b';
  get diagnostics n = row_count;
  assert n = 0, 'B must not update the trip';
  delete from public.trips;
  get diagnostics n = row_count;
  assert n = 0, 'B must not delete the trip';
  delete from public.days;
  get diagnostics n = row_count;
  assert n = 0, 'B must not delete days';
  begin
    insert into public.days (trip_id, date, position) values ('10000000-0000-0000-0000-000000000001', '2026-12-05', 9);
    raise exception 'B inserted a day';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.trip_members (trip_id, user_id)
      values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000c');
    raise exception 'B added a member';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.trip_invites (trip_id) values ('10000000-0000-0000-0000-000000000001');
    raise exception 'B made an invite';
  exception when insufficient_privilege or unique_violation then null;
  end;
  begin
    perform public.share_trip('10000000-0000-0000-0000-000000000001');
    raise exception 'B shared the trip';
  exception when raise_exception then
    if sqlerrm = 'B shared the trip' then raise; end if;
  end;
end $$;

-- A revokes the invite (C can no longer join) and removes B
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;

do $$
declare n int;
begin
  assert (select title from public.items) = 'A item (edited by B)', 'A sees B''s edit';
  delete from public.trip_invites;
  get diagnostics n = row_count;
  assert n = 1, 'A can revoke the invite';
  delete from public.trip_members where user_id = '00000000-0000-0000-0000-00000000000b';
  get diagnostics n = row_count;
  assert n = 1, 'A can remove B';
end $$;

reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
set local role authenticated;

do $$
begin
  begin
    perform public.join_trip(current_setting('test.token'));
    raise exception 'C joined with a revoked token';
  exception when raise_exception then
    if sqlerrm = 'C joined with a revoked token' then raise; end if;
  end;
end $$;

-- B, removed, sees nothing again; a member can also leave by itself
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
set local role authenticated;

do $$
begin
  assert (select count(*) from public.trips) = 0, 'removed B must not see the trip';
  assert (select count(*) from public.items) = 0, 'removed B must not see items';
end $$;

reset role;
insert into public.trip_members (trip_id, user_id)
  values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b');
set local role authenticated;

do $$
declare n int;
begin
  delete from public.trip_members where user_id = '00000000-0000-0000-0000-00000000000b';
  get diagnostics n = row_count;
  assert n = 1, 'B can leave';
end $$;

-- signed out: no access at all
reset role;
set local role anon;

do $$
begin
  begin
    perform public.join_trip('anything');
    raise exception 'anon called join_trip';
  exception when insufficient_privilege then null;
  end;
  begin
    assert (select count(*) from public.trip_members) = 0, 'anon must not see members';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
rollback;
select 'collaborators tests passed' as result;
