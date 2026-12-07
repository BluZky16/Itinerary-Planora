import { MutationObserver, onlineManager } from '@tanstack/react-query';

import { createItem, deleteItem, moveItem, updateItem, type Item, type ItemInput } from '@/api/items';
import type { Day, TripPlan } from '@/api/trips';
import { queryClient } from '@/lib/query';

// Offline editing of plan items. Online, a change runs and the screen waits for it. Offline, the change is
// queued (TanStack pauses it, and the persister saves paused changes on the device), shown at once, and sent
// when the connection is back, even after a restart.
// shortcut: on phones TanStack only knows it is offline with a network-status package hooked into onlineManager
// (@react-native-community/netinfo); until that is added, offline saves on phones fail with an error instead.

type Create = { dayId: string; index: number; input: ItemInput }; // index: its place in the day, by start time
type Update = { id: string; input: ItemInput };

const refresh = () => queryClient.invalidateQueries({ queryKey: ['trips'] });
// Keyed defaults: a queued change restored after a restart still knows what to run.
queryClient.setMutationDefaults(['items', 'create'], {
  // Created last, then placed: saved positions can have gaps, and move_item renumbers the day.
  mutationFn: async (v: Create) => moveItem(await createItem(v.dayId, 10_000, v.input), v.dayId, v.index),
  onSettled: refresh,
});
queryClient.setMutationDefaults(['items', 'update'], { mutationFn: (v: Update) => updateItem(v.id, v.input), onSettled: refresh });
queryClient.setMutationDefaults(['items', 'delete'], { mutationFn: (id: string) => deleteItem(id), onSettled: refresh });

export const QUEUED_MESSAGE = 'Saved on this device. It syncs when you are back online.';

// Items added offline have a temporary id until they sync; they cannot be edited or moved before that.
export const isLocal = (id: string) => id.startsWith('local-');

function patchDays(tripId: string, change: (days: Day[]) => Day[]) {
  queryClient.setQueryData<TripPlan>(['trips', tripId, 'plan'], (p) => p && { ...p, days: change(p.days) });
}

async function run<V>(key: string, vars: V, show: () => void): Promise<'saved' | 'queued'> {
  const m = new MutationObserver<unknown, Error, V>(queryClient, { mutationKey: ['items', key] });
  if (onlineManager.isOnline()) {
    await m.mutate(vars);
    return 'saved';
  }
  show();
  m.mutate(vars).catch(() => undefined); // fails only after reconnecting; the refetch then shows the real plan
  return 'queued';
}

export const saveNewItem = (tripId: string, v: Create) =>
  run('create', v, () =>
    patchDays(tripId, (days) =>
      days.map((d) =>
        d.id === v.dayId
          ? { ...d, items: [...d.items.slice(0, v.index), { ...v.input, id: `local-${Date.now()}`, day_id: v.dayId, position: v.index }, ...d.items.slice(v.index)] }
          : d,
      ),
    ),
  );

export const saveItem = (tripId: string, v: Update) =>
  run('update', v, () => {
    patchDays(tripId, (days) => days.map((d) => ({ ...d, items: d.items.map((i) => (i.id === v.id ? { ...i, ...v.input } : i)) })));
    queryClient.setQueryData<Item>(['trips', tripId, 'items', v.id], (i) => i && { ...i, ...v.input });
  });

export const removeItem = (tripId: string, id: string) =>
  run('delete', id, () => patchDays(tripId, (days) => days.map((d) => ({ ...d, items: d.items.filter((i) => i.id !== id) }))));
