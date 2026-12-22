import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { levelFor } from '@/core/rules';
import { Arch } from './Arch';
import { T } from './kit';
import { useMe } from './session';
import { C, GUTTER } from './theme';

/** The green header with the level arch, shared by the feed and the profile. */
export function Banner({ title, children }: { title: string; children?: ReactNode }) {
  const { user } = useMe();
  const inset = useSafeAreaInsets();
  const level = levelFor(user.xp);
  return (
    <View style={{ backgroundColor: C.bridge, paddingTop: inset.top + 20 }}>
      <StatusBar style="light" />
      <View style={{ width: '100%', maxWidth: 620, alignSelf: 'center', paddingHorizontal: GUTTER, gap: 6 }}>
        <T kind="title" color={C.ground}>{title}</T>
        <T color={C.ground}>
          {`Level ${level.level}, ${level.title}. `}
          {level.next ? `${level.next.xp - user.xp} XP to ${level.next.title}.` : 'You have reached the top level.'}
        </T>
        {children}
      </View>
      <Arch progress={level.progress} height={118} />
    </View>
  );
}
