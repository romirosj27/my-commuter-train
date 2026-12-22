import { useState } from 'react';
import { View } from 'react-native';
import { backend } from '@/backend';
import type { Interest } from '@/core/types';
import { Interests } from '@/ui/Interests';
import { Button, Field, Notice, Option, Screen, T, useAction } from '@/ui/kit';

const RULES = [
  'Meet in public, in daylight if you can, and tell a friend where you are going.',
  'You can leave a group, or report and block someone, at any time.',
  'Every quest can be done solo. You never have to meet anyone.',
];

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [interests, setInterests] = useState<Interest[]>([]);
  const [adult, setAdult] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const { busy, error, run } = useAction();

  if (step === 0) {
    return (
      <Screen top footer={<Button label="Continue" disabled={name.trim().length < 2 || !interests.length} onPress={() => setStep(1)} />}>
        <T kind="title">What should we call you?</T>
        <Field label="First name or nickname" hint="People in your group will see this." value={name} onChangeText={setName} maxLength={24} autoComplete="given-name" />
        <T kind="heading" style={{ marginTop: 8 }}>What do you like?</T>
        <T kind="small">Pick at least one. Matching quests go to the top, and you can change this later.</T>
        <Interests value={interests} onChange={setInterests} />
        <Button kind="plain" label="Sign out" onPress={() => void backend.signOut()} />
      </Screen>
    );
  }
  return (
    <Screen
      top
      footer={
        <>
          {error ? <Notice bad>{error}</Notice> : null}
          <Button label="Start exploring" busy={busy} disabled={!adult} onPress={() => void run(() => backend.call('createProfile', { name, interests, adult, analytics }))} />
          <Button kind="plain" label="Back" onPress={() => setStep(0)} />
        </>
      }>
      <T kind="title">Before you head out</T>
      <View style={{ gap: 12 }}>{RULES.map((r) => <T key={r}>{r}</T>)}</View>
      <Notice>We never ask for your location. Directions open in your maps app.</Notice>
      <View>
        <Option multi label="I'm 18 or over" detail="Needed to use the app." selected={adult} onPress={() => setAdult(!adult)} />
        <Option multi label="Share usage data" detail="Optional. Which features get used, under a random ID. Never your messages." selected={analytics} onPress={() => setAnalytics(!analytics)} />
      </View>
    </Screen>
  );
}
