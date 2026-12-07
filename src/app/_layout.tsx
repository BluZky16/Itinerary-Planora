import '../global.css';
import type { Session } from '@supabase/supabase-js';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { Stack, ThemeProvider } from 'expo-router';
import Head from 'expo-router/head';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { useColorScheme, View } from 'react-native';

import { Toaster } from '@/components/toast';
import '@/lib/offline'; // registers the queued-change handlers before the saved cache is restored
import { CACHE_MAX_AGE, CACHE_VERSION, dehydrateOptions, persister, queryClient } from '@/lib/query';
import { supabase } from '@/lib/supabase';
import { navTheme, themeVars, useColors } from '@/lib/theme';

export default function RootLayout() {
  const colors = useColors();
  const dark = useColorScheme() === 'dark';
  // undefined = still loading the stored session; null = signed out
  const [session, setSession] = useState<Session | null | undefined>(undefined);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => {
      // Drop cached data so the next user on this device never sees the previous user's trips.
      if (!next) {
        queryClient.clear();
        persister.removeClient(); // and the copy saved on the device
      }
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  if (session === undefined) return null;

  return (
    <View style={themeVars(colors)} className="flex-1 bg-base-200">
      <Head>
        {/* Web only: the marker font for titles (font-display). Metro drops remote @import in CSS. */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Permanent+Marker&display=swap" />
      </Head>
      <ThemeProvider value={navTheme(colors, dark)}>
        <StatusBar style="auto" />
        <Routes session={session} />
      </ThemeProvider>
      <Toaster />
    </View>
  );
}

function Routes({ session }: { session: Session | null }) {
  return (
    // key + buster: a different user never gets the previous user's saved cache restored.
    <PersistQueryClientProvider
      key={session?.user.id ?? 'signed-out'}
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: CACHE_MAX_AGE,
        buster: `${CACHE_VERSION}:${session?.user.id ?? 'signed-out'}`,
        dehydrateOptions,
      }}
      // Changes queued offline before a restart are sent once the saved cache is back.
      onSuccess={() => queryClient.resumePausedMutations()}>
      <Stack screenOptions={{ headerShown: false }}>
        {/* Public: the read-only share link works signed in or out. */}
        <Stack.Screen name="share/[token]" />
        <Stack.Protected guard={!!session}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
        <Stack.Protected guard={!session}>
          <Stack.Screen name="sign-in" />
        </Stack.Protected>
      </Stack>
    </PersistQueryClientProvider>
  );
}
