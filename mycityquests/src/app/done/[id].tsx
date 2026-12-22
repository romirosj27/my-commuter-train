import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { backend } from '@/backend';
import { AREAS } from '@/core/catalogue';
import { KUDOS, levelFor, streakWeeks } from '@/core/rules';
import type { Kudos } from '@/core/types';
import { Arch } from '@/ui/Arch';
import { Button, Loading, Notice, Option, Screen, T, useAction } from '@/ui/kit';
import { useMe } from '@/ui/session';
import { C } from '@/ui/theme';

const RATINGS = [[3, 'Loved it'], [2, 'It was OK'], [1, 'Not for me']] as const;

export default function Done() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid, user, mine, now } = useMe();
  const item = mine.find((m) => m.p.id === id);
  const done = item?.p.status === 'completed';
  // Celebrate only a result that has just arrived, not a look back through history.
  const [fresh] = useState(() => !item?.p.submittedAt || Date.now() - item.p.submittedAt < 15_000);
  useEffect(() => {
    if (done && fresh && Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  }, [done, fresh]);
  if (!item || item.progress === 'active') return <Loading />;
  const { p, squad } = item;
  const home = <Button label="Back to quests" onPress={() => router.navigate('/')} />;

  if (!done) {
    const copy = p.status === 'pending'
      ? ['Being checked', "You've confirmed a lot of quests today, so someone will look at this one before the XP is added. There's nothing else to do."]
      : p.status === 'rejected'
        ? ['Not accepted', "This confirmation wasn't accepted, so no XP was added. If that looks wrong, contact support from Safety and privacy."]
        : ['This quest has ended', "It finished before it was confirmed, so no XP was added. It'll come round again."];
    return <Screen footer={home}><T kind="title">{copy[0]}</T><T kind="item">{p.title}</T><T>{copy[1]}</T></Screen>;
  }

  const level = levelFor(user.xp);
  const before = levelFor(user.xp - (p.xp ?? 0));
  const levelUp = fresh && before.level < level.level;
  const weeks = streakWeeks(user, now);
  return (
    <Screen footer={home}>
      <T kind="title">{levelUp ? `New level: ${level.title}` : 'Quest done'}</T>
      {fresh ? <Arch progress={level.progress} from={levelUp ? 0 : before.progress} frame="#9DB9B1" fill={C.bridge} height={150} /> : null}
      <View>
        {p.xpLines?.map((l) => (
          <View key={l.label} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 12, paddingVertical: 9, borderBottomWidth: 1, borderColor: C.line }}>
            <T style={{ flex: 1 }}>{l.label}</T>
            <T kind="item">{`${l.xp} XP`}</T>
          </View>
        ))}
      </View>
      {p.newArea ? <Notice>{`${AREAS[p.area].name} is now in colour on your map.`}</Notice> : null}
      {fresh && weeks > 1 ? <T>{`That's ${weeks} weeks in a row.`}</T> : null}
      {p.feedbackGiven ? <Notice>Thanks, your feedback is saved.</Notice> : (
        <Feedback participationId={p.id} squadmates={squad?.everIds.filter((m) => m !== uid && squad.members[m]).map((m) => ({ uid: m, name: squad.members[m].name })) ?? []} />
      )}
    </Screen>
  );
}

function Feedback({ participationId, squadmates }: { participationId: string; squadmates: { uid: string; name: string }[] }) {
  const [rating, setRating] = useState(0);
  const [kudos, setKudos] = useState<Record<string, Kudos>>({});
  const { busy, error, run } = useAction();
  const toggle = (uid: string, k: Kudos) => setKudos(({ [uid]: old, ...rest }) => (old === k ? rest : { ...rest, [uid]: k }));
  return (
    <View style={{ gap: 14, marginTop: 8 }}>
      <View accessibilityRole="radiogroup">
        <T kind="heading">How was it?</T>
        <T kind="small">Optional. Only the MyCityQuests team sees this.</T>
        {RATINGS.map(([n, label]) => <Option key={n} label={label} selected={rating === n} onPress={() => setRating(n)} />)}
      </View>
      {rating ? squadmates.map((m) => (
        <View key={m.uid} accessibilityRole="radiogroup">
          <T kind="item">{`Say thanks to ${m.name}?`}</T>
          {(Object.keys(KUDOS) as Kudos[]).map((k) => <Option key={k} label={KUDOS[k]} selected={kudos[m.uid] === k} onPress={() => toggle(m.uid, k)} />)}
        </View>
      )) : null}
      {error ? <Notice bad>{error}</Notice> : null}
      {rating ? <Button kind="plain" label="Send feedback" busy={busy} onPress={() => void run(() => backend.call('feedback', { participationId, rating, kudos }))} /> : null}
      {squadmates.length ? <T kind="small">Something go wrong? Report it from Safety and privacy, under You.</T> : null}
    </View>
  );
}
