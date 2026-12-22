import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { C } from '@/ui/theme';

type Icon = keyof typeof Ionicons.glyphMap;
const icon = (name: string) => ({ color, size, focused }: { color: string; size: number; focused: boolean }) =>
  <Ionicons name={(focused ? name : `${name}-outline`) as Icon} color={color} size={size} />;

export default function TabsLayout() {
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: C.bridge, tabBarInactiveTintColor: C.soft, tabBarStyle: { borderTopColor: C.line, backgroundColor: C.ground, height: 58 + bottom, paddingTop: 4 }, tabBarLabelStyle: { fontSize: 12, lineHeight: 16 } }}>
      <Tabs.Screen name="index" options={{ title: 'Quests', tabBarIcon: icon('flag') }} />
      <Tabs.Screen name="map" options={{ title: 'Map', tabBarIcon: icon('map') }} />
      <Tabs.Screen name="mine" options={{ title: 'My quests', tabBarIcon: icon('people') }} />
      <Tabs.Screen name="you" options={{ title: 'You', tabBarIcon: icon('person') }} />
    </Tabs>
  );
}
