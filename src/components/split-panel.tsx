import { useQuery } from '@tanstack/react-query';
import { Text, View } from 'react-native';

import { listPeople, personName } from '@/api/members';
import type { TripPlan } from '@/api/trips';
import { formatCost } from '@/lib/plan';
import { splitExpenses } from '@/lib/split';

// Who paid what, and who pays whom to even out. Only when more than one person is on the trip.
export function SplitPanel({ trip, myId }: { trip: TripPlan; myId: string | undefined }) {
  const people = useQuery({ queryKey: ['trips', trip.id, 'people'], queryFn: () => listPeople(trip.id) });
  if (!people.data || people.data.length < 2) return null;

  const name = (id: string) => {
    const p = people.data.find((x) => x.user_id === id);
    return id === myId ? 'You' : p ? personName(p) : 'Someone';
  };
  const money = (n: number) => formatCost(n, trip.currency);
  const { balances, transfers } = splitExpenses(
    people.data.map((p) => p.user_id),
    trip.days.flatMap((d) => d.items),
  );

  return (
    <View className="gap-2 rounded-3xl border border-base-300 bg-base-100 p-4">
      <Text accessibilityRole="header" className="text-lg font-bold text-base-content">Split expenses</Text>
      <Text className="text-sm text-base-content opacity-70">
        Set &quot;Paid by&quot; on an item. Its paid amount (or its cost) is shared equally.
      </Text>
      {balances.map((b) => (
        <Text key={b.userId} className="text-base text-base-content">
          {name(b.userId)}: paid {money(b.paid)} · share {money(b.share)}
        </Text>
      ))}
      {transfers.length ? (
        transfers.map((t) => (
          <Text key={`${t.from}-${t.to}`} className="text-base font-semibold text-base-content">
            {name(t.from)} {t.from === myId ? 'pay' : 'pays'} {t.to === myId ? 'you' : name(t.to)} {money(t.amount)}
          </Text>
        ))
      ) : (
        <Text className="text-base font-semibold text-base-content">Everyone is even.</Text>
      )}
    </View>
  );
}
