import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { joinTrip } from '@/api/members';
import { ScreenState } from '@/components/screen-state';
import { queryClient } from '@/lib/query';

// Opened from an invite link. Signed-out visitors land on sign-in first (the (app) guard).
// shortcut: the link is not remembered through sign-in, so they open it again afterwards; keep the token across sign-in if that annoys people.
export default function JoinTrip() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    joinTrip(token)
      .then(async (id) => {
        await queryClient.invalidateQueries({ queryKey: ['trips'] });
        router.replace({ pathname: '/trip/[id]', params: { id } });
      })
      .catch((e: { message?: string }) => setError(new Error(e.message ?? 'Could not join the trip.')));
  }, [token]);

  return <ScreenState error={error} />;
}
