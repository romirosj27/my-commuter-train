import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { backend } from '@/backend';
import { Button, Field, Notice, Screen, T, useAction } from '@/ui/kit';

export default function SignIn() {
  const creating = useLocalSearchParams<{ create?: string }>().create === '1';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, error, run } = useAction();
  const submit = () => run(async () => {
    if (creating && password.length < 8) throw new Error('Use at least 8 characters for your password.');
    await (creating ? backend.signUp(email, password) : backend.signIn(email, password));
  });
  const reset = async () => {
    setSent(false);
    if (await run(() => backend.resetPassword(email))) setSent(true);
  };
  return (
    <Screen>
      <T kind="title">{creating ? 'Create an account' : 'Sign in'}</T>
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoComplete="email" keyboardType="email-address" textContentType="username" />
      <Field
        label="Password" hint={creating ? 'At least 8 characters.' : undefined} value={password} onChangeText={setPassword} secureTextEntry
        autoComplete={creating ? 'new-password' : 'current-password'} textContentType={creating ? 'newPassword' : 'password'} onSubmitEditing={submit} />
      {error ? <Notice bad>{error}</Notice> : null}
      {sent ? <Notice>If that email has an account, a reset link is on its way.</Notice> : null}
      <Button label={creating ? 'Create account' : 'Sign in'} busy={busy} disabled={!email || !password} onPress={submit} />
      {creating ? null : <Button kind="plain" label="Email me a reset link" disabled={busy || !email} onPress={reset} />}
      <Button kind="plain" label={creating ? 'I already have an account' : 'Create an account instead'} onPress={() => router.setParams({ create: creating ? '0' : '1' })} />
    </Screen>
  );
}
