import { Rokkitt_700Bold } from '@expo-google-fonts/rokkitt/700Bold';
import { Rokkitt_800ExtraBold } from '@expo-google-fonts/rokkitt/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { backend } from '@/backend';
import { Button, Loading, Notice, Screen, T } from '@/ui/kit';
import { SessionProvider, useSession } from '@/ui/session';
import { C, F } from '@/ui/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [loaded, failed] = useFonts({ Rokkitt_700Bold, Rokkitt_800ExtraBold });
  if (!loaded && !failed) return null;
  return (
    <SessionProvider>
      <StatusBar style="auto" />
      <Routes />
    </SessionProvider>
  );
}

function Routes() {
  const { uid, user, error, retry } = useSession();
  const loading = uid === undefined || (!!uid && user === undefined);
  useEffect(() => {
    if (!loading || error) SplashScreen.hideAsync().catch(() => {});
  }, [loading, error]);

  if (loading && error) {
    return (
      <Screen top>
        <T kind="title">We couldn't load your quests</T>
        <Notice bad>{error}</Notice>
        <Button label="Try again" onPress={retry} />
        <Button kind="plain" label="Sign out" onPress={() => void backend.signOut()} />
      </Screen>
    );
  }
  if (loading) return <Loading />;
  return (
    <Stack
      screenOptions={{
        headerTintColor: C.bridge, headerTitleStyle: { fontFamily: F.head, fontSize: 21 }, headerShadowVisible: false,
        headerStyle: { backgroundColor: C.ground }, headerBackButtonDisplayMode: 'minimal', contentStyle: { backgroundColor: C.ground },
      }}>
      <Stack.Protected guard={!uid}>
        <Stack.Screen name="welcome" options={{ headerShown: false }} />
        <Stack.Screen name="sign-in" options={{ title: '' }} />
      </Stack.Protected>
      <Stack.Protected guard={!!uid && user === null}>
        <Stack.Screen name="onboarding" options={{ headerShown: false }} />
      </Stack.Protected>
      <Stack.Protected guard={!!uid && !!user}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="quest/[id]" options={{ title: '' }} />
        <Stack.Screen name="squad/[id]" options={{ title: 'Your group' }} />
        <Stack.Screen name="done/[id]" options={{ title: '' }} />
        <Stack.Screen name="report" options={{ title: 'Report or block', presentation: 'modal' }} />
        <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      </Stack.Protected>
      <Stack.Screen name="safety" options={{ title: 'Safety and privacy' }} />
      <Stack.Screen name="+not-found" options={{ headerShown: false }} />
    </Stack>
  );
}
