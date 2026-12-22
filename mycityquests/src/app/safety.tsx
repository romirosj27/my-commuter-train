import { router } from 'expo-router';
import { View } from 'react-native';
import { LinkRow, Notice, Screen, T } from '@/ui/kit';
import { openLink } from '@/ui/openLink';
import { useSession } from '@/ui/session';

const support = process.env.EXPO_PUBLIC_SUPPORT_EMAIL;

export default function Safety() {
  const { uid, user, squads } = useSession();
  const met = new Map<string, { name: string; squadId: string }>();
  for (const s of [...squads].sort((a, b) => b.data.createdAt - a.data.createdAt)) {
    for (const m of s.data.everIds) if (m !== uid && s.data.members[m] && !met.has(m)) met.set(m, { name: s.data.members[m].name, squadId: s.id });
  }
  return (
    <Screen>
      <T kind="title">Staying safe</T>
      <Notice>In immediate danger, call 999. To report a crime that isn't an emergency, call 101.</Notice>
      <T>Meet in a public place and tell a friend where you're going and who with.</T>
      <T>Trust your judgement. You can leave at any point, for any reason, and finish the quest solo.</T>
      <T>Don't share your address, workplace or bank details, and don't lend money.</T>
      {user && met.size ? (
        <View>
          <T kind="heading">People you've been grouped with</T>
          <T kind="small">Report or block anyone here, even after you've left the group.</T>
          {[...met].slice(0, 20).map(([target, { name, squadId }]) => (
            <LinkRow key={target} icon="person-circle-outline" label={name} detail={user.blocked[target] ? 'Blocked' : undefined} onPress={() => router.push({ pathname: '/report', params: { squadId, target } })} />
          ))}
        </View>
      ) : null}
      <View style={{ gap: 10 }}>
        <T kind="heading">What we keep</T>
        <T>Your email, name, interests, quests and XP, for as long as you have an account.</T>
        <T>Group messages, for 30 days. Your group can read them, and so can a reviewer if one of you reports the other.</T>
        <T>We never ask for your location or photos. Usage data is off unless you turn it on.</T>
        <T>Deleting your account in Settings removes all of this except reports, which are kept to protect other people.</T>
      </View>
      <View style={{ gap: 6 }}>
        <T kind="heading">Contact us</T>
        {support ? <LinkRow icon="mail-outline" label={support} detail="Email support" onPress={() => openLink(`mailto:${support}`)} />
          : <T>A support address will appear here at launch.</T>}
      </View>
    </Screen>
  );
}
