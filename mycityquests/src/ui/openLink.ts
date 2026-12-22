import { Linking, Platform } from 'react-native';

export function openLink(url: string) {
  if (Platform.OS !== 'web') return void Linking.openURL(url).catch(() => {});
  // A real link click works in places where window.open is blocked.
  const a = Object.assign(document.createElement('a'), { href: url, target: '_blank', rel: 'noopener' });
  document.body.append(a);
  a.click();
  a.remove();
}
