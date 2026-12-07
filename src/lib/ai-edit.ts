import type { Item, ItemInput } from '@/api/items';
import type { Day } from '@/api/trips';

import type { AiItem } from './ai-plan';

// index: place in the day, by start time, counted among the day's other items (as `move_item` counts).
export type EditSteps = {
  create: { dayId: string; input: ItemInput; index: number }[];
  // moveTo: new day id, or null to stay. place: where it goes when its day or time changes, else null.
  update: { id: string; input: ItemInput; moveTo: string | null; place: { dayId: string; index: number } | null }[];
  remove: Item[];
};

// Where an item that starts at `time` goes in a day: before the first item that starts later.
// An item without a time goes last; items without a time are skipped when comparing.
export function timeSlot(times: (string | null)[], time: string | null): number {
  if (!time) return times.length;
  const i = times.findIndex((t) => t !== null && t.slice(0, 5) > time.slice(0, 5)); // Postgres times have seconds
  return i < 0 ? times.length : i;
}

// Fields the assistant may change. What was paid and by whom always stays as the people on the trip set it.
const FIELDS = ['type', 'title', 'start_time', 'end_time', 'place_name', 'from_place', 'to_place', 'notes', 'cost'] as const;
const same = (a: Item, b: ItemInput) =>
  FIELDS.every((f) => {
    const v = a[f];
    return (typeof v === 'string' && f.endsWith('_time') ? v.slice(0, 5) : v) === b[f]; // Postgres times have seconds
  });

// Turns the assistant's full new item list into the smallest set of changes. Unchanged items are left alone.
// A new item, or one whose day or time changes, goes in by start time.
export function planEdit(days: Day[], proposed: AiItem[]): EditSteps {
  const current = new Map(days.flatMap((d) => d.items.map((i) => [i.id, i] as const)));
  const kept = new Set(proposed.flatMap((p) => (p.id && current.has(p.id) ? [p.id] : [])));
  const steps: EditSteps = { create: [], update: [], remove: [...current.values()].filter((i) => !kept.has(i.id)) };

  // Each day as it will be, step by step, in the order the steps are applied: removes, updates, creates.
  const lists = new Map(days.map((d) => [d.id, d.items.filter((i) => kept.has(i.id)).map((i) => ({ id: i.id, time: i.start_time }))]));
  const put = (dayId: string, id: string, time: string | null) => {
    const list = lists.get(dayId)!;
    const index = timeSlot(list.map((x) => x.time), time);
    list.splice(index, 0, { id, time });
    return index;
  };

  for (const p of proposed) {
    const old = p.id ? current.get(p.id) : undefined;
    if (!old) continue;
    const dayId = days[p.day - 1].id;
    const moveTo = old.day_id === dayId ? null : dayId;
    if (!moveTo && same(old, p.input)) continue;
    let place = null;
    if (moveTo || old.start_time?.slice(0, 5) !== p.input.start_time?.slice(0, 5)) {
      const from = lists.get(old.day_id)!;
      from.splice(from.findIndex((x) => x.id === old.id), 1);
      place = { dayId, index: put(dayId, old.id, p.input.start_time) };
    }
    steps.update.push({ id: old.id, input: { ...p.input, paid: old.paid, paid_by: old.paid_by }, moveTo, place });
  }
  for (const p of proposed) {
    if (p.id && current.has(p.id)) continue;
    const dayId = days[p.day - 1].id;
    steps.create.push({ dayId, input: p.input, index: put(dayId, `new-${steps.create.length}`, p.input.start_time) });
  }
  return steps;
}
