import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { addPacking, listPacking, removePacking, setPacked } from '@/api/packing';
import { Button } from '@/components/button';
import { Input } from '@/components/input';
import { errorMessage } from '@/lib/errors';
import { queryClient } from '@/lib/query';

// Packing list for the trip, shared by everyone on it.
export function PackingPanel({ tripId }: { tripId: string }) {
  const key = ['trips', tripId, 'packing'];
  const list = useQuery({ queryKey: key, queryFn: () => listPacking(tripId) });
  const [label, setLabel] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (e) {
      setError(errorMessage(e, 'Could not save.'));
    } finally {
      setBusy(false);
    }
  }

  function add() {
    const text = label.trim();
    if (!text || busy) return;
    run(() => addPacking(tripId, text)).then(() => setLabel(''));
  }

  const items = list.data ?? [];
  const packed = items.filter((i) => i.packed).length;
  return (
    <View className="gap-2 rounded-3xl border border-base-300 bg-base-100 p-4">
      <Text accessibilityRole="header" className="text-lg font-bold text-base-content">
        Packing list{items.length ? ` (${packed} of ${items.length} packed)` : ''}
      </Text>
      {items.map((i) => (
        <View key={i.id} className="min-h-10 flex-row items-center gap-2">
          <Pressable
            accessibilityRole="checkbox"
            accessibilityState={{ checked: i.packed }}
            accessibilityLabel={i.label}
            disabled={busy}
            onPress={() => run(() => setPacked(i.id, !i.packed))}
            className="min-h-10 flex-1 flex-row items-center gap-3">
            <View
              className={`h-5 w-5 items-center justify-center rounded border ${
                i.packed ? 'border-accent bg-accent' : 'border-base-300'
              }`}>
              {i.packed ? <Text className="text-xs font-bold text-accent-content">✓</Text> : null}
            </View>
            <Text className={`flex-1 text-base text-base-content ${i.packed ? 'line-through opacity-60' : ''}`}>{i.label}</Text>
          </Pressable>
          <Button title="Remove" variant="ghost" onPress={() => run(() => removePacking(i.id))} />
        </View>
      ))}
      {list.error ? <Text className="text-sm text-error">{list.error.message}</Text> : null}
      <Input
        label="Add to pack"
        placeholder="Sunscreen"
        value={label}
        onChangeText={setLabel}
        onSubmitEditing={add}
        maxLength={200}
        returnKeyType="done"
      />
      <Button title="Add" variant="ghost" loading={busy} onPress={add} />
      {error ? <Text className="text-sm text-error">{error}</Text> : null}
    </View>
  );
}
