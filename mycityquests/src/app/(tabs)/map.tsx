import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AREAS } from '@/core/catalogue';
import type { AreaId } from '@/core/types';
import { CityMap } from '@/ui/CityMap';
import { LinkRow, T } from '@/ui/kit';
import { QuestLine } from '@/ui/QuestLine';
import { useMe } from '@/ui/session';
import { C, GUTTER } from '@/ui/theme';

const ids = Object.keys(AREAS) as AreaId[];

export default function MapScreen() {
  const { user, quests = [] } = useMe();
  const inset = useSafeAreaInsets();
  const [area, setArea] = useState<AreaId | null>(null);
  const here = quests.filter((q) => q.area === area);
  return (
    <ScrollView style={{ backgroundColor: C.ground }} contentContainerStyle={{ paddingTop: inset.top + GUTTER, width: '100%', maxWidth: 620, alignSelf: 'center' }}>
      <View style={{ paddingHorizontal: GUTTER, gap: 6, paddingBottom: 16 }}>
        <T kind="title">Your map</T>
        <T>{`${user.areas.length} of ${ids.length} areas in colour. Finish a quest in an area to fill it in. This only uses quests you confirm, never your location.`}</T>
      </View>
      <CityMap unlocked={user.areas} onPress={setArea} />
      <View style={{ padding: GUTTER, gap: 6 }}>
        {area ? (
          <>
            <T kind="heading">{AREAS[area].name}</T>
            <T>{AREAS[area].blurb}</T>
            <QuestLine quests={here} color={C.river} />
          </>
        ) : (
          <T kind="heading">Pick an area</T>
        )}
        {ids.filter((id) => id !== area).map((id) => (
          <LinkRow key={id} icon={user.areas.includes(id) ? 'checkmark-circle' : 'ellipse-outline'} label={AREAS[id].name} detail={user.areas.includes(id) ? 'Unlocked' : AREAS[id].blurb} onPress={() => setArea(id)} />
        ))}
      </View>
    </ScrollView>
  );
}
