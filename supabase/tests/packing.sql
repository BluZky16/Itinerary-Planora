-- v2 test. Run in the Supabase SQL editor after 20261207000003_packing.sql.
-- A owns a trip, B is a member, C is a stranger. Checks who can read and change the packing list, then rolls back.
-- Shows one row "packing tests passed" on success; any failure raises an error.
begin;

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'a@pack-test.local'),
  ('00000000-0000-0000-0000-00000000000b', 'b@pack-test.local'),
  ('00000000-0000-0000-0000-00000000000c', 'c@pack-test.local');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;

insert into public.trips (id, title, start_date, end_date)
  values ('10000000-0000-0000-0000-000000000001', 'Pack trip', '2026-12-01', '2026-12-02');
insert into public.packing_items (trip_id, label) values ('10000000-0000-0000-0000-000000000001', 'Passport');

do $$
begin
  begin
    insert into public.packing_items (trip_id, label) values ('10000000-0000-0000-0000-000000000001', '   ');
    raise exception 'blank label accepted';
  exception when check_violation then null;
  end;
end $$;

reset role;
insert into public.trip_members (trip_id, user_id)
  values ('10000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000000b');

-- B (member) reads, adds, ticks and removes
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
set local role authenticated;

do $$
declare n int;
begin
  assert (select count(*) from public.packing_items) = 1, 'B sees the list';
  insert into public.packing_items (trip_id, label) values ('10000000-0000-0000-0000-000000000001', 'Charger');
  update public.packing_items set packed = true where label = 'Passport';
  get diagnostics n = row_count;
  assert n = 1, 'B can tick';
  delete from public.packing_items where label = 'Charger';
  get diagnostics n = row_count;
  assert n = 1, 'B can remove';
end $$;

-- C (stranger) sees and changes nothing, and cannot add to A's trip
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
set local role authenticated;

do $$
declare n int;
begin
  assert (select count(*) from public.packing_items) = 0, 'C must not see the list';
  update public.packing_items set packed = false;
  get diagnostics n = row_count;
  assert n = 0, 'C must not tick';
  delete from public.packing_items;
  get diagnostics n = row_count;
  assert n = 0, 'C must not remove';
  begin
    insert into public.packing_items (trip_id, label) values ('10000000-0000-0000-0000-000000000001', 'Snacks');
    raise exception 'C added to A trip';
  exception when insufficient_privilege then null;
  end;
end $$;

-- A sees B's tick
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;

do $$
begin
  assert (select packed from public.packing_items where label = 'Passport'), 'A sees the tick';
end $$;

-- signed out: nothing
reset role;
set local role anon;

do $$
begin
  begin
    assert (select count(*) from public.packing_items) = 0, 'anon must not see packing';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;
rollback;
select 'packing tests passed' as result;
