import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { AREAS } from '@/core/catalogue';
import { type Progress, type QuestState, questState, slotId, periodOf } from '@/core/rules';
import type { Quest } from '@/core/types';
import { T } from './kit';
import { useDoc, useMe } from './session';
import { C } from './theme';

export const PROGRESS: Record<Progress, string> = {
  waiting: 'Finding your group', unmatched: 'No match yet', active: "You're on this", ended: 'Ended',
  pending: 'Being checked', completed: 'Done', rejected: 'Not accepted', left: 'Left',
};
export const STATE: Record<Exclude<QuestState, 'available'>, string> = {
  full: 'Full', expired: 'Not running now', unavailable: 'Paused',
};

export function useQuest(quest: Quest | undefined) {
  const { quests = [], mine, now } = useMe();
  const period = quest && periodOf(quest, now);
  const slot = useDoc<{ taken: number }>(quest?.capacity !== undefined ? `slots/${slotId(quest.id, period!.key)}` : null);
  if (!quest || !period) return null;
  const found = mine.find((m) => m.p.questId === quest.id && m.p.period === period.key && m.progress !== 'left');
  return { period, mine: found, state: questState(quest, quests, slot.data?.taken ?? 0, now) };
}

/** Quests drawn as stops on a Metro line. A filled stop is one you have joined or finished. */
export function QuestLine({ quests, color }: { quests: Quest[]; color: string }) {
  return <View>{quests.map((q, i) => <Stop key={q.id} quest={q} color={color} first={i === 0} last={i === quests.length - 1} />)}</View>;
}

function Stop({ quest, color, first, last }: { quest: Quest; color: string; first: boolean; last: boolean }) {
  const { user } = useMe();
  const info = useQuest(quest)!;
  const done = info.mine?.progress === 'completed';
  const status = info.mine ? PROGRESS[info.mine.progress] : info.state !== 'available' ? STATE[info.state] : '';
  const match = quest.interests.some((i) => user.interests.includes(i));
  const facts = `${AREAS[quest.area].name}, about ${quest.minutes} min, ${quest.xp} XP`;
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={[quest.title, facts, status].filter(Boolean).join('. ')}
      onPress={() => router.push({ pathname: '/quest/[id]', params: { id: quest.id } })}
      style={({ pressed }) => [s.row, pressed && { opacity: 0.6 }]}>
      <View style={s.rail}>
        <View style={[s.track, { backgroundColor: color, top: first ? 22 : 0 }, last ? { height: 22 } : { bottom: 0 }]} />
        <View style={[s.stop, info.mine && { backgroundColor: C.ink }]}>
          {done ? <Ionicons name="checkmark" size={14} color={C.ground} /> : null}
        </View>
      </View>
      <View style={s.text}>
        <T kind="item">{quest.title}</T>
        <T kind="small">{facts}</T>
        {status ? <T kind="small" color={C.bridge} style={{ fontWeight: '600' }}>{status}</T>
          : match ? <T kind="small">Matches your interests</T> : null}
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 14 },
  rail: { width: 26, alignItems: 'center' },
  track: { position: 'absolute', width: 9 },
  stop: { marginTop: 11, width: 24, height: 24, borderRadius: 12, borderWidth: 4, borderColor: C.ink, backgroundColor: C.ground, alignItems: 'center', justifyContent: 'center' },
  text: { flex: 1, paddingTop: 10, paddingBottom: 16, gap: 1 },
});
