import type { Item, ItemInput } from '@/api/items';
import type { Day } from '@/api/trips';

import type { AiItem } from './ai-plan';

export type EditSteps = {
  create: { dayId: string; input: ItemInput }[];
  update: { id: string; input: ItemInput; moveTo: string | null }[]; // moveTo: new day id, or null to stay
  remove: Item[];
};

// Fields the assistant may change. What was paid and by whom always stays as the people on the trip set it.
const FIELDS = ['type', 'title', 'start_time', 'end_time', 'place_name', 'from_place', 'to_place', 'notes', 'cost'] as const;
const same = (a: Item, b: ItemInput) =>
  FIELDS.every((f) => {
    const v = a[f];
    return (typeof v === 'string' && f.endsWith('_time') ? v.slice(0, 5) : v) === b[f]; // Postgres times have seconds
  });

// Turns the assistant's full new item list into the smallest set of changes. Unchanged items are left alone.
export function planEdit(days: Day[], proposed: AiItem[]): EditSteps {
  const current = new Map(days.flatMap((d) => d.items.map((i) => [i.id, i] as const)));
  const steps: EditSteps = { create: [], update: [], remove: [] };
  const kept = new Set<string>();
  for (const p of proposed) {
    const dayId = days[p.day - 1].id;
    const old = p.id ? current.get(p.id) : undefined;
    if (!old) {
      steps.create.push({ dayId, input: p.input });
      continue;
    }
    kept.add(old.id);
    const moveTo = old.day_id === dayId ? null : dayId;
    if (moveTo || !same(old, p.input)) {
      steps.update.push({ id: old.id, input: { ...p.input, paid: old.paid, paid_by: old.paid_by }, moveTo });
    }
  }
  steps.remove = [...current.values()].filter((i) => !kept.has(i.id));
  return steps;
}
