/// <reference types="jest" />
import type { Item, ItemInput } from '@/api/items';

import { planEdit, timeSlot } from './ai-edit';

const item = (id: string, day_id: string, extra: Partial<Item> = {}): Item => ({
  id, day_id, position: 0, type: 'other', title: id, start_time: null, end_time: null, place_name: null,
  from_place: null, to_place: null, notes: null, cost: null, paid: null, paid_by: null, ...extra,
});
const input = (i: Item, extra: Partial<ItemInput> = {}): ItemInput => {
  const { id: _id, day_id: _d, position: _p, ...rest } = i;
  return { ...rest, paid: null, paid_by: null, start_time: rest.start_time?.slice(0, 5) ?? null, ...extra };
};

const keep = item('keep', 'd1', { start_time: '09:00:00', paid: 50, paid_by: 'u1' });
const edit = item('edit', 'd1', { cost: 10 });
const move = item('move', 'd1');
const drop = item('drop', 'd2');
const days = [
  { id: 'd1', date: '2027-01-01', items: [keep, edit, move] },
  { id: 'd2', date: '2027-01-02', items: [drop] },
];

test('creates, updates, moves and removes only what changed; keeps paid info', () => {
  const steps = planEdit(days, [
    { day: 1, id: 'keep', input: input(keep) }, // same, "09:00" vs "09:00:00"
    { day: 1, id: 'edit', input: input(edit, { cost: 20 }) },
    { day: 2, id: 'move', input: input(move) },
    { day: 2, input: input(item('new', ''), { title: 'New dinner' }) },
  ]);
  expect(steps.create).toEqual([{ dayId: 'd2', index: 1, input: expect.objectContaining({ title: 'New dinner' }) }]);
  expect(steps.update.map((u) => [u.id, u.moveTo, u.input.cost])).toEqual([
    ['edit', null, 20],
    ['move', 'd2', null],
  ]);
  expect(steps.remove.map((r) => r.id)).toEqual(['drop']);
});

test('an update keeps what was paid and by whom', () => {
  const steps = planEdit(days, [{ day: 1, id: 'keep', input: input(keep, { title: 'Renamed' }) }]);
  expect(steps.update[0].input).toMatchObject({ title: 'Renamed', paid: 50, paid_by: 'u1' });
});

test('timeSlot: before the first later item; no time goes last; untimed items are skipped', () => {
  expect(timeSlot(['08:00:00', null, '19:00:00'], '12:30')).toBe(2);
  expect(timeSlot(['08:00:00', '19:00:00'], '07:00')).toBe(0);
  expect(timeSlot(['08:00:00', '19:00:00'], '19:00')).toBe(2); // same time: after
  expect(timeSlot(['08:00:00'], null)).toBe(1);
  expect(timeSlot([], '10:00')).toBe(0);
});

test('new items and items whose time or day changes go in by start time', () => {
  const lunch = item('lunch', 'd1', { start_time: '12:00:00' });
  const dinner = item('dinner', 'd1', { start_time: '19:00:00' });
  const museum = item('museum', 'd2', { start_time: '10:00:00' });
  const d = [
    { id: 'd1', date: '2027-01-01', items: [lunch, dinner] },
    { id: 'd2', date: '2027-01-02', items: [museum] },
  ];
  const steps = planEdit(d, [
    { day: 1, id: 'lunch', input: input(lunch, { start_time: '20:00' }) }, // later now: after dinner
    { day: 1, id: 'dinner', input: input(dinner) },
    { day: 1, id: 'museum', input: input(museum) }, // moved to day 1 at 10:00: first
    { day: 1, input: input(item('n1', ''), { start_time: '09:00' }) },
    { day: 1, input: input(item('n2', ''), { start_time: '15:00' }) },
    { day: 2, input: input(item('n3', '')) },
  ]);
  expect(steps.update.map((u) => [u.id, u.place])).toEqual([
    ['lunch', { dayId: 'd1', index: 1 }],
    ['museum', { dayId: 'd1', index: 0 }],
  ]);
  // Day 1 is now museum 10:00, dinner 19:00, lunch 20:00.
  expect(steps.create.map((c) => [c.input.title, c.dayId, c.index])).toEqual([
    ['n1', 'd1', 0],
    ['n2', 'd1', 2],
    ['n3', 'd2', 0],
  ]);
});

test('an item changed in place keeps its place', () => {
  const steps = planEdit(days, [{ day: 1, id: 'edit', input: input(edit, { cost: 20 }) }]);
  expect(steps.update[0].place).toBeNull();
});
