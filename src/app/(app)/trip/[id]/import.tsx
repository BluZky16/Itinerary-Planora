import { useQuery } from '@tanstack/react-query';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { addItems, parseTicket } from '@/api/assistant';
import { getTripPlan } from '@/api/trips';
import { AiItems } from '@/components/ai-items';
import { Button } from '@/components/button';
import { ScreenState } from '@/components/screen-state';
import { toast } from '@/components/toast';
import type { AiItem } from '@/lib/ai-plan';
import { errorMessage } from '@/lib/errors';
import { goBackOr } from '@/lib/nav';
import { queryClient } from '@/lib/query';
import { useColors } from '@/lib/theme';

const MAX_TEXT = 5000; // the function cuts there too

// Paste a ticket or booking email; the assistant turns it into items, which are added only after a check.
export default function ImportTicket() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const colors = useColors();
  const plan = useQuery({ queryKey: ['trips', id, 'plan'], queryFn: () => getTripPlan(id) });
  const [text, setText] = useState('');
  const [result, setResult] = useState<{ reply: string; items: AiItem[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!plan.data) return <ScreenState error={plan.error} onRetry={() => plan.refetch()} />;
  const trip = plan.data;

  async function run(action: () => Promise<void>, fallback: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (e) {
      setError(errorMessage(e, fallback));
    } finally {
      setBusy(false);
    }
  }

  const read = () =>
    run(async () => {
      if (!text.trim()) throw new Error('Paste the text first.');
      setResult(null);
      setResult(await parseTicket(text, trip));
    }, 'Could not read the text.');

  const add = () =>
    run(async () => {
      await addItems(trip, result!.items);
      await queryClient.invalidateQueries({ queryKey: ['trips'] });
      goBackOr({ pathname: '/trip/[id]', params: { id } });
      toast('Added to the plan.');
    }, 'Could not add the items.');

  return (
    <ScrollView className="flex-1 bg-base-200" contentContainerClassName="mx-auto w-full max-w-xl gap-4 p-4">
      <Text className="text-base text-base-content">
        Paste a ticket, booking confirmation or email. The assistant turns flights, trains, hotel stays and bookings into plan
        items for this trip. You check them before anything is added.
      </Text>
      <TextInput
        accessibilityLabel="Ticket or booking text"
        multiline
        value={text}
        onChangeText={setText}
        maxLength={MAX_TEXT}
        placeholder="Paste the text here"
        placeholderTextColor={colors.muted}
        textAlignVertical="top"
        style={{ minHeight: 160 }}
        className="rounded-lg border border-base-300 bg-base-100 p-3 text-base text-base-content"
      />
      <Button title="Read it" loading={busy && !result} onPress={read} />
      {result ? (
        <View className="gap-3 rounded-3xl border border-base-300 bg-base-100 p-4">
          <Text className="text-base text-base-content">{result.reply}</Text>
          <AiItems items={result.items} days={trip.days} currency={trip.currency} />
          {result.items.length ? (
            <Button
              title={`Add ${result.items.length} ${result.items.length === 1 ? 'item' : 'items'} to the plan`}
              loading={busy}
              onPress={add}
            />
          ) : null}
        </View>
      ) : null}
      {error ? <Text className="text-sm text-error">{error}</Text> : null}
      <Text className="text-xs text-base-content opacity-70">
        The text and your trip title and dates go to Google’s free Gemini service, which may use them to improve its products.
        Check the times and prices: the assistant can misread them.
      </Text>
    </ScrollView>
  );
}
