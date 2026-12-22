import { router } from 'expo-router';
import { View } from 'react-native';
import { FORMATS } from '@/core/rules';
import { formatLeft } from '@/core/time';
import { Button, LinkRow, Screen, T } from '@/ui/kit';
import { PROGRESS } from '@/ui/QuestLine';
import { type MyQuest, useMe } from '@/ui/session';

const CURRENT = ['waiting', 'unmatched', 'active'];

export default function Mine() {
  const { mine, now } = useMe();
  const current = mine.filter((m) => CURRENT.includes(m.progress));
  const past = mine.filter((m) => !CURRENT.includes(m.progress) && m.progress !== 'left');
  const open = ({ p }: MyQuest) =>
    p.status === 'joined' ? router.push({ pathname: '/quest/[id]', params: { id: p.questId } }) : router.push({ pathname: '/done/[id]', params: { id: p.id } });
  return (
    <Screen top>
      <T kind="title">My quests</T>
      {current.length ? (
        <View>
          {current.map((m) => (
            <LinkRow
              key={m.p.id} icon={m.progress === 'active' ? 'walk' : 'hourglass-outline'} label={m.p.title}
              detail={`${PROGRESS[m.progress]}. ${FORMATS[m.p.format].label}, ${formatLeft(m.p.endsAt - now)}.`} onPress={() => open(m)} />
          ))}
        </View>
      ) : (
        <View style={{ gap: 14 }}>
          <T>Nothing on the go. Pick a quest and it will wait for you here.</T>
          <Button label="See today's quests" onPress={() => router.navigate('/')} />
        </View>
      )}
      {past.length ? (
        <View style={{ marginTop: 12 }}>
          <T kind="heading">History</T>
          {past.map((m) => (
            <LinkRow
              key={m.p.id} icon={m.progress === 'completed' ? 'checkmark-circle' : 'time-outline'} label={m.p.title}
              detail={`${PROGRESS[m.progress]} ${new Date(m.p.submittedAt ?? m.p.joinedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}${m.p.xp ? `, ${m.p.xp} XP` : ''}`}
              onPress={() => open(m)} />
          ))}
        </View>
      ) : null}
    </Screen>
  );
}
