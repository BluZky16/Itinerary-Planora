import { useMutation, useQuery } from '@tanstack/react-query';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import Head from 'expo-router/head';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';

import { moveItem, TYPE_LABELS, type Item } from '@/api/items';
import { deleteTrip, getTripPlan, type Day, type TripPlan } from '@/api/trips';
import { AttachmentsPanel } from '@/components/attachments-panel';
import { Button } from '@/components/button';
import { HeaderButton } from '@/components/header-button';
import { ScreenState } from '@/components/screen-state';
import { MembersPanel } from '@/components/members-panel';
import { PackingPanel } from '@/components/packing-panel';
import { SharePanel } from '@/components/share-panel';
import { SplitPanel } from '@/components/split-panel';
import { toast } from '@/components/toast';
import { dayTotal, formatCost, formatDay, formatRange, formatTime, moveInPlan, tripTotal } from '@/lib/plan';
import { errorMessage } from '@/lib/errors';
import { exportTripPdf } from '@/lib/export-pdf';
import { isLocal } from '@/lib/offline';
import { queryClient } from '@/lib/query';
import { useUser } from '@/lib/session';

type Move = { itemId: string; dayId: string; index: number };

export default function TripDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const key = ['trips', id, 'plan'];
  const plan = useQuery({ queryKey: key, queryFn: () => getTripPlan(id) });
  const me = useUser();

  // Reorder shows at once, then the database confirms; on failure the old order comes back.
  const move = useMutation({
    mutationFn: (m: Move) => moveItem(m.itemId, m.dayId, m.index),
    onMutate: async (m) => {
      await queryClient.cancelQueries({ queryKey: key });
      const prev = queryClient.getQueryData<TripPlan>(key);
      if (prev) queryClient.setQueryData(key, moveInPlan(prev, m.itemId, m.dayId, m.index));
      return { prev };
    },
    onError: (_e, _m, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(key, ctx.prev);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });

  // Two taps to delete: Alert.alert does nothing on web, so confirm in-place instead.
  const [confirming, setConfirming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  if (!plan.data) return <ScreenState error={plan.error} onRetry={() => plan.refetch()} />;
  const t = plan.data;
  const isOwner = t.owner_id === me?.id;

  async function remove() {
    if (!confirming) return setConfirming(true);
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteTrip(id);
      queryClient.removeQueries({ queryKey: ['trips', id] });
      await queryClient.invalidateQueries({ queryKey: ['trips'] });
      router.replace('/itineraries');
      toast('Trip deleted.');
    } catch (e) {
      setDeleteError(errorMessage(e, 'Could not delete the trip.'));
      setDeleting(false);
    }
  }

  return (
    <ScrollView className="flex-1 bg-base-200" contentContainerClassName="mx-auto w-full max-w-xl gap-4 p-4">
      <Stack.Screen
        options={{
          title: t.title,
          // Trip details are the owner's; members edit the plan only.
          headerRight: isOwner
            ? () => <HeaderButton label="Edit" onPress={() => router.push({ pathname: '/trip/[id]/edit', params: { id } })} />
            : undefined,
        }}
      />
      <Head>
        <title>{`${t.title} · Itinerary`}</title>
      </Head>
      <View className="gap-1 rounded-3xl border border-base-300 bg-base-100 p-4">
        <Text accessibilityRole="header" className="font-display text-3xl text-primary">{t.title}</Text>
        {t.destination ? <Text className="text-base text-base-content">{t.destination}</Text> : null}
        <Text className="text-sm text-base-content opacity-70">
          {formatRange(t.start_date, t.end_date)}
        </Text>
        <Text className="text-base font-semibold text-base-content">
          Total cost: {formatCost(tripTotal(t), t.currency)}
          {tripTotal(t, 'paid') ? ` · paid ${formatCost(tripTotal(t, 'paid'), t.currency)}` : ''}
        </Text>
      </View>

      {move.error ? <Text className="text-sm text-error">Could not move: {move.error.message}</Text> : null}

      {t.days.map((day, n) => (
        <DaySection key={day.id} tripId={id} day={day} number={n + 1} currency={t.currency} onMove={move.mutate} />
      ))}

      <Button title="Add from a ticket" variant="ghost" onPress={() => router.push({ pathname: '/trip/[id]/import', params: { id } })} />
      <Button title="Change with AI" variant="ghost" onPress={() => router.push({ pathname: '/trip/[id]/assistant', params: { id } })} />
      <Button
        title="Export PDF"
        variant="ghost"
        onPress={() => exportTripPdf(t).catch((e) => toast(errorMessage(e, 'Could not export the PDF.')))}
      />
      <AttachmentsPanel tripId={id} />
      <PackingPanel tripId={id} />
      <SplitPanel trip={t} myId={me?.id} />
      <MembersPanel tripId={id} isOwner={isOwner} myId={me?.id} />
      {isOwner ? (
        <>
          <SharePanel tripId={id} token={t.share_token} />
          {deleteError ? <Text className="text-sm text-error">{deleteError}</Text> : null}
          <Button
            title={confirming ? 'Confirm: delete this trip' : 'Delete trip'}
            variant="danger"
            loading={deleting}
            onPress={remove}
          />
        </>
      ) : null}
    </ScrollView>
  );
}

type DayProps = { tripId: string; day: Day; number: number; currency: string | null; onMove: (m: Move) => void };

function DaySection({ tripId, day, number, currency, onMove }: DayProps) {
  const total = dayTotal(day);
  return (
    <View className="gap-2">
      <View className="flex-row items-baseline justify-between px-1">
        <Text accessibilityRole="header" className="text-lg font-bold text-base-content">
          Day {number} · {formatDay(day.date)}
        </Text>
        {total ? <Text className="text-sm text-base-content opacity-70">{formatCost(total, currency)}</Text> : null}
      </View>

      {day.items.length ? null : (
        <Text className="px-1 text-sm text-base-content opacity-70">Nothing planned yet.</Text>
      )}
      {day.items.map((item, i) => (
        <ItemRow
          key={item.id}
          tripId={tripId}
          item={item}
          currency={currency}
          onUp={i > 0 ? () => onMove({ itemId: item.id, dayId: day.id, index: i - 1 }) : undefined}
          onDown={i < day.items.length - 1 ? () => onMove({ itemId: item.id, dayId: day.id, index: i + 1 }) : undefined}
        />
      ))}

      <Button
        title={`Add to day ${number}`}
        variant="ghost"
        onPress={() => router.push({ pathname: '/trip/[id]/item/new', params: { id: tripId, dayId: day.id } })}
      />
    </View>
  );
}

type ItemProps = { tripId: string; item: Item; currency: string | null; onUp?: () => void; onDown?: () => void };

function ItemRow({ tripId, item, currency, onUp, onDown }: ItemProps) {
  const time = [formatTime(item.start_time), formatTime(item.end_time)].filter(Boolean).join('–');
  const pending = isLocal(item.id); // added offline, not synced yet
  const where = item.type === 'transport'
    ? [item.from_place, item.to_place].filter(Boolean).join(' → ')
    : item.place_name;
  return (
    <View className="flex-row items-stretch gap-2 rounded-3xl border border-base-300 bg-base-100 p-3">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={pending ? `${item.title}, waiting to sync` : `Edit ${item.title}`}
        disabled={pending}
        onPress={() => router.push({ pathname: '/trip/[id]/item/[itemId]', params: { id: tripId, itemId: item.id } })}
        className="flex-1 gap-1">
        <View className="flex-row items-center gap-2">
          {time ? <Text className="text-sm font-semibold text-base-content">{time}</Text> : null}
          <Text className="rounded-full bg-base-300 px-2 text-xs text-base-content">{TYPE_LABELS[item.type]}</Text>
        </View>
        <Text className="text-base font-semibold text-base-content">{item.title}</Text>
        {pending ? <Text className="text-xs text-base-content opacity-70">Waiting to sync</Text> : null}
        {where ? <Text className="text-sm text-base-content opacity-70">{where}</Text> : null}
        {item.cost != null || item.paid != null ? (
          <Text className="text-sm text-base-content">
            {[item.cost != null && formatCost(item.cost, currency), item.paid != null && `paid ${formatCost(item.paid, currency)}`]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        ) : null}
      </Pressable>
      {/* A lone item has nowhere to move within its day; moving to another day is in its edit form. */}
      {!pending && (onUp || onDown) ? (
        <View className="justify-between gap-1">
          <MoveButton label={`Move ${item.title} up`} symbol="↑" onPress={onUp} />
          <MoveButton label={`Move ${item.title} down`} symbol="↓" onPress={onDown} />
        </View>
      ) : null}
    </View>
  );
}

function MoveButton({ label, symbol, onPress }: { label: string; symbol: string; onPress?: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !onPress }}
      disabled={!onPress}
      onPress={onPress}
      className={`h-11 w-11 items-center justify-center rounded-lg bg-base-300 ${onPress ? '' : 'opacity-30'}`}>
      <Text className="text-lg text-base-content">{symbol}</Text>
    </Pressable>
  );
}
