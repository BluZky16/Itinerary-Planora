import { useQuery } from '@tanstack/react-query';
import { getDocumentAsync } from 'expo-document-picker';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { listAttachments, openAttachment, removeAttachment, uploadAttachment } from '@/api/attachments';
import { Button } from '@/components/button';
import { displayName } from '@/lib/attachment-name';
import { errorMessage } from '@/lib/errors';
import { queryClient } from '@/lib/query';

const MAX_BYTES = 10 * 1024 * 1024; // same limit as the bucket
const TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/heic', 'text/plain'];

// Tickets and bookings for the trip, shared by everyone on it.
export function AttachmentsPanel({ tripId }: { tripId: string }) {
  const key = ['trips', tripId, 'attachments'];
  const files = useQuery({ queryKey: key, queryFn: () => listAttachments(tripId) });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState('');

  async function run(action: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await action();
      await queryClient.invalidateQueries({ queryKey: key });
    } catch (e) {
      setError(errorMessage(e, 'Something went wrong.'));
    } finally {
      setBusy(false);
    }
  }

  async function pick() {
    const res = await getDocumentAsync({ type: TYPES, copyToCacheDirectory: true });
    const f = res.assets?.[0];
    if (res.canceled || !f) return;
    if (f.size && f.size > MAX_BYTES) return setError('Files can be up to 10 MB.');
    await run(() => uploadAttachment(tripId, f));
  }

  return (
    <View className="gap-2 rounded-3xl border border-base-300 bg-base-100 p-4">
      <Text accessibilityRole="header" className="text-lg font-bold text-base-content">Files</Text>
      <Text className="text-sm text-base-content opacity-70">Tickets and bookings: PDF, image or text, up to 10 MB.</Text>
      {files.data?.map((f) => (
        <View key={f.key} className="min-h-10 flex-row items-center gap-2">
          <Pressable
            accessibilityRole="link"
            onPress={() => openAttachment(tripId, f.key).catch((e) => setError(errorMessage(e, 'Could not open the file.')))}
            className="min-h-10 flex-1 justify-center">
            <Text className="text-base text-accent underline">{displayName(f.key)}</Text>
          </Pressable>
          <Button
            title={confirm === f.key ? 'Confirm: delete' : 'Delete'}
            variant="ghost"
            onPress={() => (confirm === f.key ? run(() => removeAttachment(tripId, f.key)) : setConfirm(f.key))}
          />
        </View>
      ))}
      {files.error ? <Text className="text-sm text-error">{errorMessage(files.error, 'Could not load files.')}</Text> : null}
      <Button title="Add a file" variant="ghost" loading={busy} onPress={() => pick().catch((e) => setError(errorMessage(e, 'Could not add the file.')))} />
      {error ? <Text className="text-sm text-error">{error}</Text> : null}
    </View>
  );
}
