import { useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { ITEM_TYPES, TYPE_LABELS, type ItemInput } from '@/api/items';
import { Button } from '@/components/button';
import { Chips } from '@/components/chips';
import { DateField } from '@/components/date-field';
import { Input } from '@/components/input';
import { errorMessage } from '@/lib/errors';
import { parseItemForm, type ItemFormErrors, type ItemFormValues } from '@/lib/item-form';
import { formatTime } from '@/lib/plan';

const TYPE_OPTIONS = ITEM_TYPES.map((t) => ({ value: t, label: TYPE_LABELS[t] }));

type Props = {
  initial?: ItemInput;
  // Shown only when editing, to move the item to another day.
  days?: { options: { value: string; label: string }[]; initial: string };
  // The trip's people, for "Paid by". Hidden when only one person is on the trip.
  people?: { value: string; label: string }[];
  submitLabel: string;
  onSubmit: (input: ItemInput, dayId?: string) => Promise<unknown>;
};

export function ItemForm({ initial, days, people, submitLabel, onSubmit }: Props) {
  const [values, setValues] = useState<ItemFormValues>({
    type: initial?.type ?? 'attraction',
    title: initial?.title ?? '',
    start_time: formatTime(initial?.start_time ?? null),
    end_time: formatTime(initial?.end_time ?? null),
    place_name: initial?.place_name ?? '',
    from_place: initial?.from_place ?? '',
    to_place: initial?.to_place ?? '',
    notes: initial?.notes ?? '',
    cost: initial?.cost != null ? String(initial.cost) : '',
    paid: initial?.paid != null ? String(initial.paid) : '',
    paid_by: initial?.paid_by ?? '',
  });
  const [dayId, setDayId] = useState(days?.initial);
  const [errors, setErrors] = useState<ItemFormErrors>({});
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);

  const field = (key: Exclude<keyof ItemFormValues, 'type' | 'paid_by'>) => ({
    value: values[key],
    onChangeText: (text: string) => setValues((v) => ({ ...v, [key]: text })),
    error: errors[key],
    // Web: Enter in a text field saves (multiline notes keep Enter for new lines). Not on phones, where
    // return just closes the keyboard and would save a half-filled form.
    ...(Platform.OS === 'web' ? { onSubmitEditing: submit } : {}),
  });

  async function submit() {
    if (saving) return; // Enter can fire while a save is running: never create the item twice
    const result = parseItemForm(values);
    if ('errors' in result) return setErrors(result.errors);
    setErrors({});
    setSaveError('');
    setSaving(true);
    try {
      await onSubmit(result.input, dayId);
    } catch (e) {
      setSaveError(errorMessage(e, 'Could not save.'));
    } finally {
      setSaving(false);
    }
  }

  const transport = values.type === 'transport';
  return (
    <View className="gap-4">
      <Chips label="Type" options={TYPE_OPTIONS} value={values.type} onChange={(type) => setValues((v) => ({ ...v, type }))} />
      <Input
        label="Title"
        placeholder={transport ? 'Train to Bandung' : 'Tanah Lot temple'}
        {...field('title')}
      />
      {transport ? (
        <>
          <Input label="From (optional)" placeholder="Jakarta Gambir" {...field('from_place')} />
          <Input label="To (optional)" placeholder="Bandung" {...field('to_place')} />
        </>
      ) : (
        <Input label="Place (optional)" placeholder="Place name or address" {...field('place_name')} />
      )}
      <View className="flex-row gap-3">
        <View className="flex-1">
          <DateField label="Start (optional)" mode="time" optional {...field('start_time')} />
        </View>
        <View className="flex-1">
          <DateField label="End (optional)" mode="time" optional {...field('end_time')} />
        </View>
      </View>
      <View className="flex-row gap-3">
        <View className="flex-1">
          <Input label="Cost (optional)" placeholder="150000" keyboardType="decimal-pad" {...field('cost')} />
        </View>
        <View className="flex-1">
          <Input label="Paid (optional)" placeholder="0" keyboardType="decimal-pad" {...field('paid')} />
        </View>
      </View>
      {people && people.length > 1 ? (
        <Chips
          label="Paid by"
          options={[{ value: '', label: 'Nobody yet' }, ...people]}
          value={values.paid_by}
          onChange={(paid_by) => setValues((v) => ({ ...v, paid_by }))}
        />
      ) : null}
      <Input label="Notes (optional)" multiline textAlignVertical="top" style={{ minHeight: 80 }} {...field('notes')} />
      {days && dayId ? <Chips label="Day" options={days.options} value={dayId} onChange={setDayId} /> : null}
      {saveError ? <Text className="text-sm text-error">{saveError}</Text> : null}
      <Button title={submitLabel} onPress={submit} loading={saving} />
    </View>
  );
}
