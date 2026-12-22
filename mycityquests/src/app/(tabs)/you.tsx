import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { CONFIG, KUDOS, streakWeeks } from '@/core/rules';
import { AREAS } from '@/core/catalogue';
import type { Kudos } from '@/core/types';
import { Banner } from '@/ui/Banner';
import { LinkRow, T } from '@/ui/kit';
import { useMe } from '@/ui/session';
import { C, GUTTER } from '@/ui/theme';

export default function You() {
  const { user, now } = useMe();
  const weeks = streakWeeks(user, now);
  const facts: [string, string][] = [
    ['XP', String(user.xp)],
    ['Quests finished', String(user.completed)],
    ['Areas in colour', `${user.areas.length} of ${Object.keys(AREAS).length}`],
    ['Weekly streak', weeks === 1 ? '1 week' : `${weeks} weeks`],
  ];
  const cred = Object.entries(user.cred) as [Kudos, number][];
  return (
    <ScrollView style={{ backgroundColor: C.ground }}>
      <Banner title={user.name} />
      <View style={{ width: '100%', maxWidth: 620, alignSelf: 'center', padding: GUTTER, gap: 28 }}>
        <View>
          {facts.map(([k, v]) => (
            <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingVertical: 9, borderBottomWidth: 1, borderColor: C.line }}>
              <T>{k}</T>
              <T kind="item">{v}</T>
            </View>
          ))}
          <T kind="small" style={{ marginTop: 10 }}>Finish at least one quest between Monday and Sunday, Newcastle time, to keep your streak.</T>
        </View>
        <View style={{ gap: 6 }}>
          <T kind="heading">Squad Cred</T>
          {cred.length ? cred.map(([k, n]) => <T key={k}>{`${KUDOS[k]}: ${n}`}</T>) : <T>Thank-yous from people you quest with appear here.</T>}
          <T kind="small">{`Others only see your top thank-you, once ${CONFIG.credThreshold} people have given it.`}</T>
        </View>
        <View>
          <LinkRow icon="shield-checkmark-outline" label="Safety and privacy" onPress={() => router.push('/safety')} />
          <LinkRow icon="settings-outline" label="Settings" detail="Name, interests, blocked people, account" onPress={() => router.push('/settings')} />
        </View>
      </View>
    </ScrollView>
  );
}
