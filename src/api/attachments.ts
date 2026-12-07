import { Linking } from 'react-native';

import { storageName } from '@/lib/attachment-name';
import { supabase } from '@/lib/supabase';

const bucket = () => supabase.storage.from('attachments');

export type Attachment = { key: string; size: number | null };

export async function listAttachments(tripId: string): Promise<Attachment[]> {
  const { data, error } = await bucket().list(tripId, { sortBy: { column: 'created_at', order: 'asc' } });
  if (error) throw error;
  return data.map((f) => ({ key: f.name, size: (f.metadata?.size as number | undefined) ?? null }));
}

// `file` is set on web (a File); on phones the picked file is read from its local uri.
export async function uploadAttachment(
  tripId: string,
  picked: { name: string; uri: string; mimeType?: string; file?: File },
): Promise<void> {
  const body = picked.file ?? (await (await fetch(picked.uri)).arrayBuffer());
  const { error } = await bucket().upload(`${tripId}/${storageName(picked.name)}`, body, {
    contentType: picked.mimeType,
  });
  if (error) throw error;
}

// Opens a short-lived link (5 minutes) in the browser or the phone's viewer.
export async function openAttachment(tripId: string, key: string): Promise<void> {
  const { data, error } = await bucket().createSignedUrl(`${tripId}/${key}`, 300);
  if (error) throw error;
  await Linking.openURL(data.signedUrl);
}

export async function removeAttachment(tripId: string, key: string): Promise<void> {
  const { error } = await bucket().remove([`${tripId}/${key}`]);
  if (error) throw error;
}
