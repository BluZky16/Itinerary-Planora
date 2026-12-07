import { onlineManager, useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { getItem, moveItem, type Item, type ItemInput } from '@/api/items';
import { listPeople, personName } from '@/api/members';
import { getTripPlan, type TripPlan } from '@/api/trips';
import { Button } from '@/components/button';
import { ItemForm } from '@/components/item-form';
import { ScreenState } from '@/components/screen-state';
import { toast } from '@/components/toast';
import { errorMessage } from '@/lib/errors';
import { goBackOr } from '@/lib/nav';
import { formatDay, timeSlot } from '@/lib/plan';
import { QUEUED_MESSAGE, removeItem, saveItem } from '@/lib/offline';
import { queryClient } from '@/lib/query';

export default function EditItem() {
  const { id, itemId } = useLocalSearchParams<{ id: string; itemId: string }>();
  const item = useQuery({
    queryKey: ['trips', id, 'items', itemId],
    queryFn: () => getItem(itemId),
    // Offline, an item never opened before still comes from the saved plan.
    initialData: (): Item | undefined =>
      queryClient.getQueryData<TripPlan>(['trips', id, 'plan'])?.days.flatMap((d) => d.items).find((i) => i.id === itemId),
  });
  const plan = useQuery({ queryKey: ['trips', id, 'plan'], queryFn: () => getTripPlan(id) });
  const people = useQuery({ queryKey: ['trips', id, 'people'], queryFn: () => listPeople(id) });
  const payers = people.data?.map((p) => ({ value: p.user_id, label: personName(p) }));
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  if (!item.data || !plan.data) {
    const error = item.error ?? plan.error;
    return <ScreenState error={error} onRetry={() => (item.error ? item.refetch() : plan.refetch())} />;
  }
  const days = plan.data.days;
  const done = (r: 'saved' | 'queued', message: string) => {
    goBackOr({ pathname: '/trip/[id]', params: { id } });
    toast(r === 'saved' ? message : QUEUED_MESSAGE);
  };

  async function save(input: ItemInput, dayId?: string) {
    const target = days.find((d) => d.id === dayId);
    const moving = target && target.id !== item.data!.day_id;
    if (moving && !onlineManager.isOnline()) throw new Error('Moving to another day needs a connection.');
    const r = await saveItem(id, { id: itemId, input });
    // A new day or time puts it in by start time. Offline the time is saved and the order stays.
    const day = target ?? days.find((d) => d.id === item.data!.day_id);
    const retimed = item.data!.start_time?.slice(0, 5) !== input.start_time?.slice(0, 5);
    if (day && r === 'saved' && (moving || retimed)) {
      const others = day.items.filter((i) => i.id !== itemId);
      await moveItem(itemId, day.id, timeSlot(others.map((i) => i.start_time), input.start_time));
      await queryClient.invalidateQueries({ queryKey: ['trips'] });
    }
    done(r, 'Changes saved.');
  }

  async function remove() {
    if (!confirming) return setConfirming(true);
    setDeleting(true);
    setDeleteError('');
    try {
      const r = await removeItem(id, itemId);
      queryClient.removeQueries({ queryKey: ['trips', id, 'items', itemId] });
      done(r, 'Item deleted.');
    } catch (e) {
      setDeleteError(errorMessage(e, 'Could not delete.'));
      setDeleting(false);
    }
  }

  return (
    <ScrollView className="flex-1 bg-base-200" contentContainerClassName="mx-auto w-full max-w-xl gap-4 p-4">
      <ItemForm
        initial={item.data}
        days={{
          options: days.map((d, n) => ({ value: d.id, label: `Day ${n + 1} · ${formatDay(d.date)}` })),
          initial: item.data.day_id,
        }}
        people={payers}
        submitLabel="Save changes"
        onSubmit={save}
      />
      <View className="gap-2">
        {deleteError ? <Text className="text-sm text-error">{deleteError}</Text> : null}
        <Button
          title={confirming ? 'Confirm: delete this item' : 'Delete'}
          variant="danger"
          loading={deleting}
          onPress={remove}
        />
      </View>
    </ScrollView>
  );
}
