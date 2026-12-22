import { ScrollView, View } from 'react-native';
import { backend } from '@/backend';
import { liveQuests, periodOf } from '@/core/rules';
import { formatLeft } from '@/core/time';
import type { Quest } from '@/core/types';
import { Banner } from '@/ui/Banner';
import { Button, Loading, Notice, T } from '@/ui/kit';
import { QuestLine } from '@/ui/QuestLine';
import { useMe } from '@/ui/session';
import { C, GUTTER } from '@/ui/theme';

export default function Feed() {
  const { quests, user, now, error, retry } = useMe();
  if (!quests && !error) return <Loading label="Loading quests" />;
  const live = liveQuests(quests ?? [], now);
  const score = (q: Quest) => q.interests.filter((i) => user.interests.includes(i)).length;
  const forYou = (list: Quest[]) => [...list].sort((a, b) => score(b) - score(a));
  return (
    <ScrollView style={{ backgroundColor: C.ground }}>
      <Banner title="Quests in Newcastle" />
      <View style={{ width: '100%', maxWidth: 620, alignSelf: 'center', padding: GUTTER, gap: 28 }}>
        {backend.mode === 'demo' ? <Notice>Demo: saved on this device only, and squadmates are simulated.</Notice> : null}
        {user.suspended ? <Notice bad>This account is suspended. See Safety under You to contact support.</Notice> : null}
        {error ? <View style={{ gap: 10 }}><Notice bad>{error}</Notice><Button label="Try again" onPress={retry} /></View> : null}
        {([['Today', live.daily, C.metro], ['This week', live.weekly, C.bridge]] as const).map(([title, list, color]) => (
          list.length ? (
            <View key={title} style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
                <T kind="heading">{title}</T>
                <T kind="small">{formatLeft(periodOf(list[0], now).endsAt - now)}</T>
              </View>
              <QuestLine quests={forYou(list)} color={color} />
            </View>
          ) : null
        ))}
        {quests?.length === 0 ? <T>No quests are published yet. Check back soon.</T> : null}
      </View>
    </ScrollView>
  );
}
