import type { ItemInput, ItemType } from '@/api/items';
import type { TripInput } from '@/api/trips';

import { parseItemForm } from './item-form';
import { tripDays } from './plan';
import { parseTripForm } from './trip-form';

// The assistant's output is untrusted text. This is the one gate it passes before the app shows it
// or writes it: it reuses the trip and item form rules, so a plan can never save what a form would refuse.

export const MAX_PLAN_ITEMS = 60;
const MAX_TEXT = 200;
const MAX_NOTES = 500;
const MAX_MONEY = 1e12;

// Exhaustive on purpose: an ItemType missing here (or extra) is a compile error.
const ITEM_TYPE: Record<ItemType, true> = { attraction: true, lodging: true, restaurant: true, transport: true, other: true };

export type AiPlan = { trip: TripInput; items: { day: number; input: ItemInput }[] }; // day: 1 = first day of the trip
export type PlanResult = { plan: AiPlan } | { error: string };

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

// Shared by the three assistant modes: one rule set for untrusted model output.
function reader() {
  let bad = ''; // first invalid field; the helpers record it and return '' so parsing can go on
  const text = (v: unknown, name: string, max = MAX_TEXT) => {
    if (v == null) return '';
    if (typeof v === 'string' && v.length <= max) return v;
    bad ||= `"${name}" is missing, not text, or too long.`;
    return '';
  };
  const money = (v: unknown, name: string) => {
    if (v == null) return '';
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= MAX_MONEY) return String(Math.round(v * 100) / 100);
    bad ||= `"${name}" must be a number, 0 or more.`;
    return '';
  };
  // Models like "09:30:00"; the item form wants "09:30".
  const time = (v: unknown, name: string) => {
    const s = text(v, name, 8);
    return /^\d\d:\d\d:\d\d$/.test(s) ? s.slice(0, 5) : s;
  };
  return { text, money, time, bad: () => bad };
}

export type AiItem = { day: number; input: ItemInput; id?: string };

// `ids`: existing item ids the model may refer to (edit mode). Without it, any "id" is ignored.
function validateItems(rawItems: unknown, days: number, ids?: Set<string>): { items: AiItem[] } | { error: string } {
  if (!Array.isArray(rawItems)) return { error: 'The plan items are not a list.' };
  if (rawItems.length > MAX_PLAN_ITEMS) return { error: `The plan has more than ${MAX_PLAN_ITEMS} items.` };
  const items: AiItem[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < rawItems.length; i++) {
    const it: unknown = rawItems[i];
    const at = `Item ${i + 1}`;
    if (!isRecord(it)) return { error: `${at} is not an object.` };
    const { day, type, id } = it;
    if (typeof day !== 'number' || !Number.isInteger(day) || day < 1 || day > days) {
      return { error: `${at}: day must be a whole number from 1 to ${days}.` };
    }
    // hasOwnProperty, not `in`: "constructor" and "toString" must not pass as types.
    if (typeof type !== 'string' || !Object.prototype.hasOwnProperty.call(ITEM_TYPE, type)) {
      return { error: `${at}: unknown type.` };
    }
    let keep: string | undefined;
    if (ids && id != null) {
      if (typeof id !== 'string' || !ids.has(id) || seen.has(id)) return { error: `${at}: unknown or repeated id.` };
      seen.add(id);
      keep = id;
    }
    const r = reader();
    const item = parseItemForm({
      type: type as ItemType,
      title: r.text(it.title, 'title'),
      start_time: r.time(it.start_time, 'start_time'),
      end_time: r.time(it.end_time, 'end_time'),
      place_name: r.text(it.place_name, 'place_name'),
      from_place: r.text(it.from_place, 'from_place'),
      to_place: r.text(it.to_place, 'to_place'),
      notes: r.text(it.notes, 'notes', MAX_NOTES),
      cost: r.money(it.cost, 'cost'),
      paid: '', // the model never sets what was paid or by whom
      paid_by: '',
    });
    if (r.bad()) return { error: `${at}: ${r.bad()}` };
    if ('errors' in item) return { error: `${at}: ${Object.values(item.errors)[0] ?? 'not valid.'}` };
    items.push({ day, input: item.input, ...(keep ? { id: keep } : {}) });
  }
  // The model lists items in any order. By day, then by time; items without a time go last (the sort is stable).
  items.sort((a, b) => a.day - b.day || (a.input.start_time ?? '99').localeCompare(b.input.start_time ?? '99'));
  return { items };
}

export function validatePlan(raw: unknown): PlanResult {
  if (!isRecord(raw)) return { error: 'The plan is not an object.' };
  const r = reader();
  const trip = parseTripForm({
    title: r.text(raw.title, 'title'),
    destination: r.text(raw.destination, 'destination'),
    start_date: r.text(raw.start_date, 'start_date', 10),
    end_date: r.text(raw.end_date, 'end_date', 10),
    budget: r.money(raw.budget, 'budget'),
    currency: r.text(raw.currency, 'currency', 3),
  });
  if (r.bad()) return { error: r.bad() };
  if ('errors' in trip) return { error: Object.values(trip.errors)[0] ?? 'The trip is not valid.' };
  const result = validateItems(raw.items ?? [], tripDays(trip.input));
  return 'error' in result ? result : { plan: { trip: trip.input, items: result.items } };
}

type TripDates = { start_date: string; end_date: string };

// Ticket or email text read by the model: items carry a date, which must fall inside the trip.
export function validateParsed(raw: unknown, trip: TripDates): { items: AiItem[] } | { error: string } {
  if (!Array.isArray(raw)) return { error: 'The items are not a list.' };
  const start = Date.parse(trip.start_date);
  const withDays: unknown[] = [];
  for (let i = 0; i < raw.length; i++) {
    const it: unknown = raw[i];
    if (!isRecord(it) || typeof it.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(it.date)) {
      return { error: `Item ${i + 1}: date must be YYYY-MM-DD.` };
    }
    if (it.date < trip.start_date || it.date > trip.end_date) {
      return { error: `Item ${i + 1} is on ${it.date}, outside the trip dates.` };
    }
    withDays.push({ ...it, day: Math.round((Date.parse(it.date) - start) / 86_400_000) + 1 });
  }
  return validateItems(withDays, tripDays(trip));
}

// The assistant's changes to an existing trip: the full new list of items. Kept items carry their id.
export function validateEdit(raw: unknown, trip: TripDates & { itemIds: string[] }): { items: AiItem[] } | { error: string } {
  if (!isRecord(raw)) return { error: 'The plan is not an object.' };
  return validateItems(raw.items ?? [], tripDays(trip), new Set(trip.itemIds));
}
