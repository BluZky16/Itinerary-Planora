import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { createInvite, getInvite, listPeople, personName, removeMember, revokeInvite } from '@/api/members';
import { Button } from '@/components/button';
import { errorMessage } from '@/lib/errors';
import { queryClient } from '@/lib/query';
import { copyOrShare, inviteUrl } from '@/lib/share';

// Who is on the trip. The owner invites by link and removes people; a member can leave.
export function MembersPanel({ tripId, isOwner, myId }: { tripId: string; isOwner: boolean; myId: string | undefined }) {
  const people = useQuery({ queryKey: ['trips', tripId, 'people'], queryFn: () => listPeople(tripId) });
  const invite = useQuery({ queryKey: ['trips', tripId, 'invite'], queryFn: () => getInvite(tripId), enabled: isOwner });
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [confirmLeave, setConfirmLeave] = useState(false);

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true);
    setError('');
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: ['trips', tripId] });
      setNote(done);
    } catch (e) {
      setError(errorMessage(e, 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  }

  async function leave() {
    if (!confirmLeave) return setConfirmLeave(true);
    await run(() => removeMember(tripId, myId!), '');
    queryClient.removeQueries({ queryKey: ['trips', tripId] });
    await queryClient.invalidateQueries({ queryKey: ['trips'] });
    router.replace('/itineraries');
  }

  const token = invite.data;
  return (
    <View className="gap-2 rounded-3xl border border-base-300 bg-base-100 p-4">
      <Text accessibilityRole="header" className="text-lg font-bold text-base-content">People</Text>
      {people.data?.map((p) => (
        <View key={p.user_id} className="min-h-10 flex-row items-center justify-between gap-2">
          <Text className="flex-1 text-base text-base-content">
            {personName(p)}
            {p.is_owner ? ' (owner)' : ''}
            {p.user_id === myId ? ' (you)' : ''}
          </Text>
          {isOwner && !p.is_owner ? (
            <Button title="Remove" variant="ghost" onPress={() => run(() => removeMember(tripId, p.user_id), 'Removed.')} />
          ) : null}
        </View>
      ))}
      {people.error ? <Text className="text-sm text-error">{people.error.message}</Text> : null}

      {isOwner ? (
        token ? (
          <>
            <Text className="text-sm text-base-content opacity-70">
              Anyone who opens this link while signed in can edit the plan. Trip details stay yours.
            </Text>
            <Text selectable className="text-sm text-base-content">{inviteUrl(token)}</Text>
            <Button
              title="Copy invite link"
              onPress={() =>
                copyOrShare(inviteUrl(token))
                  .then((r) => setNote(r === 'copied' ? 'Link copied.' : ''))
                  .catch((e) => setError(errorMessage(e, 'Could not copy the link.')))
              }
            />
            <Button title="Stop inviting" variant="ghost" loading={busy} onPress={() => run(() => revokeInvite(tripId), 'Invite link is off.')} />
          </>
        ) : (
          <Button title="Invite people" loading={busy} onPress={() => run(() => createInvite(tripId), 'Invite link created.')} />
        )
      ) : (
        <Button
          title={confirmLeave ? 'Confirm: leave this trip' : 'Leave trip'}
          variant="danger"
          loading={busy}
          onPress={leave}
        />
      )}
      {note ? <Text className="text-sm text-base-content">{note}</Text> : null}
      {error ? <Text className="text-sm text-error">{error}</Text> : null}
    </View>
  );
}
