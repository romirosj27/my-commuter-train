import { Redirect } from 'expo-router';
import { useSession } from '@/ui/session';

/** Old links, and screens that closed when someone signed in or out, land somewhere useful. */
export default function NotFound() {
  const { uid, user } = useSession();
  return <Redirect href={!uid ? '/welcome' : user ? '/' : '/onboarding'} />;
}
