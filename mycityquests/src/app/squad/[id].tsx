import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { backend } from '@/backend';
import { CONFIG, KUDOS } from '@/core/rules';
import type { Message } from '@/core/types';
import { Button, LinkRow, Loading, Notice, Screen, T, useAction } from '@/ui/kit';
import { useMe, useRows } from '@/ui/session';
import { C, GUTTER } from '@/ui/theme';

export default function SquadScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { uid, user, squads, quests, now } = useMe();
  const inset = useSafeAreaInsets();
  const squad = squads.find((s) => s.id === id)?.data;
  const member = !!squad?.memberIds.includes(uid);
  const messages = useRows<Message>(member ? `squads/${id}/messages` : null);
  const [text, setText] = useState('');
  const { busy, error, run } = useAction();
  const scroll = useRef<ScrollView>(null);
  const shown = (messages.data ?? []).filter((m) => !user.blocked[m.data.uid]).sort((a, b) => a.data.at - b.data.at);
  useEffect(() => {
    const t = setTimeout(() => scroll.current?.scrollToEnd({ animated: false }), 50);
    return () => clearTimeout(t);
  }, [shown.length]);

  if (!squad) return <Loading />;
  if (!member) {
    return (
      <Screen>
        <T kind="title">You've left this group</T>
        <T>The chat is closed to you. You can still report or block people from Safety and privacy.</T>
        <Button label="Safety and privacy" onPress={() => router.replace('/safety')} />
      </Screen>
    );
  }
  const others = squad.memberIds.filter((m) => m !== uid);
  const closed = now >= squad.chatClosesAt;
  const send = async () => {
    const draft = text;
    if (await run(() => backend.call('sendMessage', { squadId: id, text: draft }))) setText((t) => (t === draft ? '' : t));
  };
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.ground }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <Stack.Screen options={{ title: quests?.find((q) => q.id === squad.questId)?.title ?? 'Your group' }} />
      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={s.list}>
        {others.map((m) => {
          const { name, level, cred } = squad.members[m];
          return <LinkRow key={m} icon="person-circle-outline" label={name} detail={`Level ${level}${cred ? `, ${KUDOS[cred].toLowerCase()}` : ''}. Tap to report or block.`} onPress={() => router.push({ pathname: '/report', params: { squadId: id, target: m } })} />;
        })}
        <T kind="small">Agree a public place to meet. Don't share your address or money. Messages are deleted after 30 days.</T>
        {messages.error ? <Notice bad>{messages.error}</Notice> : null}
        {shown.map(({ id: key, data: m }) => {
          const own = m.uid === uid;
          return (
            <View key={key} style={[s.bubble, own ? s.own : s.other]}>
              {own ? null : <T kind="small" style={{ fontWeight: '600' }}>{m.name}</T>}
              <T>{m.text}</T>
            </View>
          );
        })}
      </ScrollView>
      <View style={[s.bar, { paddingBottom: Math.max(inset.bottom, 12) }]}>
        {error ? <Notice bad>{error}</Notice> : null}
        {!squad.ready ? <T kind="small">Chat opens again when someone else joins.</T> : closed ? <T kind="small">This chat has closed.</T> : (
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-end' }}>
            <TextInput accessibilityLabel="Message" placeholder="Message your group" placeholderTextColor={C.soft} value={text} onChangeText={setText} maxLength={CONFIG.messageMaxLength} multiline style={s.input} />
            <Button label="Send" busy={busy} disabled={!text.trim()} onPress={() => void send()} />
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  list: { padding: GUTTER, gap: 10, width: '100%', maxWidth: 620, alignSelf: 'center' },
  bubble: { maxWidth: '82%', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 14 },
  own: { alignSelf: 'flex-end', backgroundColor: C.metro, borderBottomRightRadius: 3 },
  other: { alignSelf: 'flex-start', backgroundColor: C.riverPale, borderBottomLeftRadius: 3 },
  bar: { borderTopWidth: 1, borderColor: C.line, paddingHorizontal: GUTTER, paddingTop: 12, gap: 8, width: '100%', maxWidth: 620, alignSelf: 'center' },
  input: { flex: 1, borderWidth: 1.5, borderColor: C.soft, borderRadius: 8, minHeight: 52, maxHeight: 130, paddingHorizontal: 14, paddingVertical: 14, fontSize: 16, color: C.ink },
});
