/// <reference types="jest" />
import type { Item, ItemInput } from '@/api/items';

import { planEdit } from './ai-edit';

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
  expect(steps.create).toEqual([{ dayId: 'd2', input: expect.objectContaining({ title: 'New dinner' }) }]);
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
