import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { backend } from '@/backend';
import { REPORT_CATEGORIES } from '@/core/rules';
import type { ReportCategory } from '@/core/types';
import { Button, Field, Notice, Option, Screen, T, useAction } from '@/ui/kit';
import { useMe } from '@/ui/session';

export default function ReportScreen() {
  const { squadId, target } = useLocalSearchParams<{ squadId: string; target: string }>();
  const { squads, user } = useMe();
  const name = squads.find((s) => s.id === squadId)?.data.members[target]?.name ?? user.blocked[target] ?? 'this person';
  const [category, setCategory] = useState<ReportCategory | null>(null);
  const [note, setNote] = useState('');
  const [result, setResult] = useState('');
  const { busy, error, run } = useAction();
  const already = !!user.blocked[target];
  const report = async () => {
    if (await run(() => backend.call('report', { squadId, target, category, note }))) setResult('reported');
  };
  const block = async () => {
    if (await run(() => backend.call('block', { target }))) setResult((r) => (r ? 'both' : 'blocked'));
  };

  if (result) {
    const blocked = already || result !== 'reported';
    return (
      <Screen footer={<><Button label="Done" onPress={() => (blocked ? router.dismissTo('/') : router.back())} /></>}>
        <T kind="title">{result === 'blocked' ? `${name} is blocked` : 'Report sent'}</T>
        {result !== 'blocked' ? <T>{`A person will review it. We won't tell ${name} who reported them.`}</T> : null}
        {blocked ? <T>You won't be matched again, and neither of you can message the other here. If you were on a quest together, it's now solo.</T> : (
          <>
            {error ? <Notice bad>{error}</Notice> : null}
            <Button kind="danger" label={`Block ${name} too`} busy={busy} onPress={() => void block()} />
          </>
        )}
        {backend.mode === 'demo' ? <Notice>Demo: nothing was sent. The report stays on this device.</Notice> : null}
      </Screen>
    );
  }
  return (
    <Screen footer={<>{error ? <Notice bad>{error}</Notice> : null}<Button label="Send report" busy={busy} disabled={!category} onPress={() => void report()} /></>}>
      <T kind="title">{name}</T>
      <Notice>In immediate danger? Call 999.</Notice>
      {already ? null : <Button kind="danger" label={`Block ${name}`} disabled={busy} onPress={() => void block()} />}
      <View accessibilityRole="radiogroup">
        <T kind="heading">What happened?</T>
        {(Object.keys(REPORT_CATEGORIES) as ReportCategory[]).map((c) => <Option key={c} label={REPORT_CATEGORIES[c]} selected={category === c} onPress={() => setCategory(c)} />)}
      </View>
      <Field label="Anything else we should know? (optional)" value={note} onChangeText={setNote} multiline maxLength={1000} />
      <T kind="small">The last 20 messages in your group chat go with the report so it can be reviewed.</T>
    </Screen>
  );
}
