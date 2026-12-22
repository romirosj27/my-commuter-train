import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { backend } from '@/backend';
import { Arch } from '@/ui/Arch';
import { Button, Notice, T, useAction } from '@/ui/kit';
import { C, GUTTER } from '@/ui/theme';

export default function Welcome() {
  const inset = useSafeAreaInsets();
  const { busy, error, run } = useAction();
  const demo = backend.mode === 'demo';
  return (
    <View style={[s.page, { paddingTop: inset.top + 28, paddingBottom: Math.max(inset.bottom, 24) }]}>
      <StatusBar style="light" />
      <View style={s.words}>
        <T kind="item" color={C.metro}>MyCityQuests</T>
        <T kind="title" color={C.ground} style={{ fontSize: 46, lineHeight: 46 }}>Go and find the Newcastle you walk past</T>
        <T color={C.ground}>Small quests around the city, on your own or with people you're matched with.</T>
      </View>
      <View style={s.bridge}><Arch progress={1} from={0} height={190} /></View>
      <View style={s.actions}>
        {error ? <Notice bad>{error}</Notice> : null}
        {demo ? (
          <>
            <Button label="Try the demo" busy={busy} onPress={() => void run(() => backend.signUp('', ''))} />
            <T kind="small" color={C.ground}>The demo needs no account. Everything stays on this device and other people are simulated.</T>
          </>
        ) : (
          <>
            <Button label="Create an account" onPress={() => router.push({ pathname: '/sign-in', params: { create: '1' } })} />
            <Button label="Sign in" onPress={() => router.push('/sign-in')} />
          </>
        )}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: C.bridge, justifyContent: 'space-between' },
  words: { paddingHorizontal: GUTTER, gap: 14, width: '100%', maxWidth: 620, alignSelf: 'center' },
  bridge: { backgroundColor: C.bridge },
  actions: { paddingHorizontal: GUTTER, gap: 12, width: '100%', maxWidth: 620, alignSelf: 'center' },
});
