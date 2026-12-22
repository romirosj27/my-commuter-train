import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { backend } from '@/backend';
import { AREAS } from '@/core/catalogue';
import { FORMATS, INTERESTS } from '@/core/rules';
import { formatLeft } from '@/core/time';
import type { Format, Quest } from '@/core/types';
import { openLink } from '@/ui/openLink';
import { Button, ConfirmButton, LinkRow, Loading, Notice, Option, Screen, T, useAction } from '@/ui/kit';
import { STATE, useQuest } from '@/ui/QuestLine';
import { useMe } from '@/ui/session';
import { C } from '@/ui/theme';

function directions(q: Quest) {
  const query = encodeURIComponent(q.mapQuery ?? `${q.place}, Tyne and Wear`);
  return Platform.OS === 'ios' ? `https://maps.apple.com/?q=${query}` : `https://www.google.com/maps/search/?api=1&query=${query}`;
}

export default function QuestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { quests, now } = useMe();
  const quest = quests?.find((q) => q.id === id);
  const info = useQuest(quest);
  const [format, setFormat] = useState<Format | null>(null);
  const { busy, error, run } = useAction();
  useEffect(() => {
    if (id) backend.call('track', { event: 'quest_viewed', questId: id }).catch(() => {});
  }, [id]);

  if (!quests) return <Loading />;
  if (!quest || !info) return <Screen><T kind="title">Quest not found</T><T>It may have been removed.</T><Button label="Back to quests" onPress={() => router.navigate('/')} /></Screen>;

  const { mine, state, period } = info;
  const act = (action: 'join' | 'leave' | 'goSolo' | 'keepWaiting' | 'complete', input: object) => run(() => backend.call(action, input));
  const pid = { participationId: mine?.p.id };
  const complete = async () => {
    if (await act('complete', pid)) router.replace({ pathname: '/done/[id]', params: { id: mine!.p.id } });
  };

  let footer = null;
  if (mine?.progress === 'active') footer = <Button label="I've done this quest" busy={busy} onPress={complete} />;
  else if (mine?.progress === 'unmatched') {
    footer = (
      <>
        <Button label="Do it solo instead" busy={busy} onPress={() => void act('goSolo', pid)} />
        <Button kind="plain" label="Keep looking" disabled={busy} onPress={() => void act('keepWaiting', pid)} />
      </>
    );
  } else if (mine?.progress === 'waiting') footer = <Button kind="plain" label="Do it solo instead" busy={busy} onPress={() => void act('goSolo', pid)} />;
  else if (mine) footer = <Button label="See your result" onPress={() => router.push({ pathname: '/done/[id]', params: { id: mine.p.id } })} />;
  else if (state === 'available') {
    footer = <Button label={format ? `Join ${format === 'solo' ? 'solo' : `and find a ${format}`}` : 'Choose how to go'} disabled={!format} busy={busy} onPress={() => void act('join', { questId: quest.id, format })} />;
  }

  return (
    <Screen footer={footer || error ? <>{error ? <Notice bad>{error}</Notice> : null}{footer}</> : undefined}>
      <Stack.Screen options={{ title: AREAS[quest.area].name }} />
      <T kind="title">{quest.title}</T>
      <T style={{ fontSize: 18, lineHeight: 26 }}>{quest.summary}</T>

      {state !== 'available' && !mine ? (
        <Notice>{state === 'full' ? 'Full for now. A place may open if someone leaves.' : state === 'expired' ? 'Not running right now. Quests rotate, so it will come round again.' : `${STATE[state]} for the moment.`}</Notice>
      ) : null}
      {mine?.progress === 'waiting' ? (
        <Notice>{`Finding your ${mine.p.format}. ${mine.squad?.memberIds.length ?? 1} joined so far. You can close the app and check back.`}</Notice>
      ) : null}
      {mine?.progress === 'unmatched' ? <Notice>Nobody has joined yet. Go solo for the same XP, or keep looking.</Notice> : null}
      {mine?.squad?.ready && mine.p.squadId ? (
        <LinkRow icon="chatbubbles-outline" label={`Your ${mine.p.format} is ready`} detail="See who's coming and chat" onPress={() => router.push({ pathname: '/squad/[id]', params: { id: mine.p.squadId! } })} />
      ) : null}

      <View style={{ gap: 12 }}>
        {quest.steps.map((step, i) => (
          <View key={step} style={{ flexDirection: 'row', gap: 12 }}>
            <T kind="item" color={C.bridge} style={{ width: 18 }}>{i + 1}</T>
            <T style={{ flex: 1 }}>{step}</T>
          </View>
        ))}
      </View>

      <LinkRow icon="navigate-outline" label={quest.place} detail="Open in maps" onPress={() => openLink(directions(quest))} />

      <View style={{ gap: 10 }}>
        <Fact icon="time-outline">{`About ${quest.minutes} min. ${formatLeft(period.endsAt - now)}.${quest.when ? ` ${quest.when}` : ''}`}</Fact>
        <Fact icon="star-outline">{`${quest.xp} XP, whichever way you do it.`}</Fact>
        <Fact icon="accessibility-outline">{quest.access}</Fact>
        <Fact icon="shield-checkmark-outline">{quest.safety}</Fact>
        <Fact icon="heart-outline">{quest.interests.map((i) => INTERESTS[i]).join(', ')}</Fact>
      </View>

      {!mine && state === 'available' ? (
        <View accessibilityRole="radiogroup">
          <T kind="heading">How do you want to go?</T>
          {quest.formats.map((f) => <Option key={f} label={FORMATS[f].label} detail={FORMATS[f].blurb} selected={format === f} onPress={() => setFormat(f)} />)}
          {format && format !== 'solo' ? <Notice>Your group will see your name, level and top Squad Cred. Nothing else. If no one joins within a day, you can go solo.</Notice> : null}
        </View>
      ) : null}
      {mine && ['active', 'waiting', 'unmatched'].includes(mine.progress) ? (
        <ConfirmButton label="Leave this quest" confirm="Tap again to leave" busy={busy} onPress={() => void act('leave', pid)} />
      ) : null}
    </Screen>
  );
}

function Fact({ icon, children }: { icon: keyof typeof Ionicons.glyphMap; children: string }) {
  return (
    <View style={{ flexDirection: 'row', gap: 14 }}>
      <Ionicons name={icon} size={22} color={C.bridge} />
      <T style={{ flex: 1 }}>{children}</T>
    </View>
  );
}
