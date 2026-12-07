import { supabase } from '@/lib/supabase';

export type Person = { user_id: string; email: string | null; is_owner: boolean }; // email is null for guests

export const personName = (p: Person) => p.email || 'Guest';

// Owner and members of a trip (database function: only for people on that trip).
export async function listPeople(tripId: string): Promise<Person[]> {
  const { data, error } = await supabase.rpc('trip_people', { p_trip_id: tripId });
  if (error) throw error;
  return data;
}

// The owner's invite token, or null when invites are off. Members get null too (they cannot read invites).
export async function getInvite(tripId: string): Promise<string | null> {
  const { data, error } = await supabase.from('trip_invites').select('token').eq('trip_id', tripId).maybeSingle();
  if (error) throw error;
  return data?.token ?? null;
}

export async function createInvite(tripId: string): Promise<void> {
  const { error } = await supabase.from('trip_invites').insert({ trip_id: tripId });
  if (error) throw error;
}

// The old link stops working at once.
export async function revokeInvite(tripId: string): Promise<void> {
  const { error } = await supabase.from('trip_invites').delete().eq('trip_id', tripId);
  if (error) throw error;
}

// Owner removes someone, or a member removes themselves (leaves).
export async function removeMember(tripId: string, userId: string): Promise<void> {
  const { error } = await supabase.from('trip_members').delete().eq('trip_id', tripId).eq('user_id', userId);
  if (error) throw error;
}

export async function joinTrip(token: string): Promise<string> {
  const { data, error } = await supabase.rpc('join_trip', { p_token: token });
  if (error) throw error;
  return data;
}
