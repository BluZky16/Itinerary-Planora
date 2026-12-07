import { Text, View } from 'react-native';

import { TYPE_LABELS } from '@/api/items';
import type { Day } from '@/api/trips';
import type { AiItem } from '@/lib/ai-plan';
import { formatCost, formatDay, formatTime } from '@/lib/plan';

// Read-only list of proposed items, grouped by the trip's days.
export function AiItems({ items, days, currency }: { items: AiItem[]; days: Day[]; currency: string | null }) {
  return (
    <View className="gap-2">
      {days.map((d, n) => {
        const today = items.filter((i) => i.day === n + 1);
        if (!today.length) return null;
        return (
          <View key={d.id} className="gap-1">
            <Text className="text-sm font-semibold text-base-content">Day {n + 1} · {formatDay(d.date)}</Text>
            {today.map(({ input }, k) => (
              <View key={k} className="flex-row justify-between gap-3">
                <Text className="flex-1 text-sm text-base-content">
                  {formatTime(input.start_time) ? `${formatTime(input.start_time)} ` : ''}
                  {input.title}
                  <Text className="opacity-70"> ({TYPE_LABELS[input.type]})</Text>
                  {input.notes ? <Text className="opacity-70">{`\n${input.notes}`}</Text> : null}
                </Text>
                {input.cost != null ? <Text className="text-sm text-base-content">{formatCost(input.cost, currency)}</Text> : null}
              </View>
            ))}
          </View>
        );
      })}
    </View>
  );
}
