import { supabase } from '@/lib/supabase';

export type PackingItem = { id: string; label: string; packed: boolean };

export async function listPacking(tripId: string): Promise<PackingItem[]> {
  const { data, error } = await supabase
    .from('packing_items')
    .select('id, label, packed')
    .eq('trip_id', tripId)
    .order('created_at');
  if (error) throw error;
  return data;
}

export async function addPacking(tripId: string, label: string): Promise<void> {
  const { error } = await supabase.from('packing_items').insert({ trip_id: tripId, label });
  if (error) throw error;
}

export async function setPacked(id: string, packed: boolean): Promise<void> {
  const { error } = await supabase.from('packing_items').update({ packed }).eq('id', id);
  if (error) throw error;
}

export async function removePacking(id: string): Promise<void> {
  const { error } = await supabase.from('packing_items').delete().eq('id', id);
  if (error) throw error;
}
