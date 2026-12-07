import { useState } from 'react';
import { Text, View } from 'react-native';

import { applyEdit } from '@/api/assistant';
import type { TripPlan } from '@/api/trips';
import { Button } from '@/components/button';
import { toast } from '@/components/toast';
import { planEdit } from '@/lib/ai-edit';
import type { AiItem } from '@/lib/ai-plan';
import { errorMessage } from '@/lib/errors';
import { goBackOr } from '@/lib/nav';
import { queryClient } from '@/lib/query';

// The assistant's changes to a trip, as a list. Nothing is saved until "Apply changes".
export function EditCard({ trip, items }: { trip: TripPlan; items: AiItem[] }) {
  // Frozen at first render: after "Apply changes" the plan refreshes, and the list must not change with it.
  const [{ steps, lines }] = useState(() => describe(trip, items));
  const [saving, setSaving] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState('');

  async function apply() {
    if (saving || done) return; // a double tap must not apply twice
    setSaving(true);
    setError('');
    try {
      await applyEdit(steps);
      setDone(true);
      toast('Trip updated.');
      goBackOr({ pathname: '/trip/[id]', params: { id: trip.id } });
    } catch (e) {
      setError(`${errorMessage(e, 'Could not save.')} Some changes may already be saved: check the trip.`);
    } finally {
      await queryClient.invalidateQueries({ queryKey: ['trips'] });
      setSaving(false);
    }
  }

  return (
    <View className="gap-2 rounded-3xl border border-base-300 bg-base-100 p-4">
      {lines.length ? (
        lines.map((l, n) => (
          <Text key={n} className="text-sm text-base-content">
            {l}
          </Text>
        ))
      ) : (
        <Text className="text-sm text-base-content">No changes to the plan.</Text>
      )}
      {lines.length && !done ? <Button title="Apply changes" loading={saving} onPress={apply} /> : null}
      {done ? <Text className="text-sm text-base-content">Changes applied.</Text> : null}
      {error ? <Text className="text-sm text-error">{error}</Text> : null}
    </View>
  );
}

function describe(trip: TripPlan, items: AiItem[]) {
  const steps = planEdit(trip.days, items);
  const dayOf = (dayId: string) => `day ${trip.days.findIndex((d) => d.id === dayId) + 1}`;
  const title = (id: string) => trip.days.flatMap((d) => d.items).find((i) => i.id === id)?.title ?? '';
  const lines = [
    ...steps.create.map((c) => `Add “${c.input.title}” on ${dayOf(c.dayId)}`),
    ...steps.update.map((u) =>
      u.moveTo ? `Move “${title(u.id)}” to ${dayOf(u.moveTo)}${u.input.title !== title(u.id) ? ` as “${u.input.title}”` : ''}` : `Change “${title(u.id)}”${u.input.title !== title(u.id) ? ` to “${u.input.title}”` : ''}`,
    ),
    ...steps.remove.map((r) => `Remove “${r.title}”`),
  ];
  return { steps, lines };
}
