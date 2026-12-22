import { useState } from 'react';
import { View } from 'react-native';
import { backend } from '@/backend';
import { Interests } from '@/ui/Interests';
import { Button, ConfirmButton, Field, Notice, Option, Screen, T, useAction } from '@/ui/kit';
import { useMe } from '@/ui/session';

export default function Settings() {
  const { user } = useMe();
  const [name, setName] = useState(user.name);
  const [interests, setInterests] = useState(user.interests);
  const [analytics, setAnalytics] = useState(user.analytics);
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    setSaved(false);
    set(v);
  };
  const blocked = Object.entries(user.blocked);
  const save = async () => setSaved(await run(() => backend.call('updateProfile', { name, interests, analytics })));
  return (
    <Screen>
      <Field label="Name" value={name} onChangeText={edit(setName)} maxLength={24} />
      <View>
        <T kind="heading">Interests</T>
        <Interests value={interests} onChange={edit(setInterests)} />
      </View>
      <View>
        <T kind="heading">Privacy</T>
        <Option multi label="Share usage data" detail="Which features get used, under a random ID. Never your messages." selected={analytics} onPress={() => edit(setAnalytics)(!analytics)} />
      </View>
      {error ? <Notice bad>{error}</Notice> : null}
      {saved ? <Notice>Changes saved.</Notice> : null}
      <Button label="Save changes" busy={busy} disabled={name.trim().length < 2 || !interests.length} onPress={() => void save()} />
      <View style={{ gap: 8, marginTop: 12 }}>
        <T kind="heading">Blocked people</T>
        {blocked.length ? blocked.map(([uid, who]) => (
          <ConfirmButton key={uid} label={`Unblock ${who}`} confirm={`Tap again to unblock ${who}`} busy={busy} onPress={() => void run(() => backend.call('unblock', { target: uid }))} />
        )) : <T>You haven't blocked anyone.</T>}
      </View>
      <View style={{ gap: 10, marginTop: 12 }}>
        <T kind="heading">Account</T>
        <Button kind="plain" label="Sign out" onPress={() => void backend.signOut()} />
        <ConfirmButton label="Delete my account" confirm="Tap again to delete everything" busy={busy} onPress={() => void run(() => backend.call('deleteAccount'))} />
        <T kind="small">Deletes your profile, quests, XP and messages straight away. This can't be undone.</T>
      </View>
    </Screen>
  );
}
