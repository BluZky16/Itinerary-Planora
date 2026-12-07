import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { ScrollView } from 'react-native';

import type { ItemInput } from '@/api/items';
import { listPeople, personName } from '@/api/members';
import { getTripPlan } from '@/api/trips';
import { ItemForm } from '@/components/item-form';
import { ScreenState } from '@/components/screen-state';
import { toast } from '@/components/toast';
import { goBackOr } from '@/lib/nav';
import { QUEUED_MESSAGE, saveNewItem } from '@/lib/offline';
import { timeSlot } from '@/lib/plan';

export default function NewItem() {
  const { id, dayId } = useLocalSearchParams<{ id: string; dayId: string }>();
  const plan = useQuery({ queryKey: ['trips', id, 'plan'], queryFn: () => getTripPlan(id) });
  const people = useQuery({ queryKey: ['trips', id, 'people'], queryFn: () => listPeople(id) });
  const payers = people.data?.map((p) => ({ value: p.user_id, label: personName(p) }));

  if (!plan.data) return <ScreenState error={plan.error} onRetry={() => plan.refetch()} />;
  const day = plan.data.days.find((d) => d.id === dayId);
  if (!day) return <ScreenState error={new Error('This day is no longer part of the trip.')} />;

  async function save(input: ItemInput) {
    // New items go in by start time. Saving also refreshes Budget and Dashboard costs.
    const index = timeSlot(day!.items.map((i) => i.start_time), input.start_time);
    const r = await saveNewItem(id, { dayId, index, input });
    goBackOr({ pathname: '/trip/[id]', params: { id } });
    toast(r === 'saved' ? 'Added to the plan.' : QUEUED_MESSAGE);
  }

  return (
    <ScrollView className="flex-1 bg-base-200" contentContainerClassName="mx-auto w-full max-w-xl p-4">
      <ItemForm people={payers} submitLabel="Add" onSubmit={save} />
    </ScrollView>
  );
}
