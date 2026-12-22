import { createContext, type ReactNode, useContext, useEffect, useMemo, useState } from 'react';
import { backend } from '@/backend';
import type { Row, Where } from '@/core/db';
import { type Progress, progressOf } from '@/core/rules';
import type { Participation, Quest, Squad, User } from '@/core/types';

type Loaded<T> = { data: T | undefined; error: string };

/** undefined while loading, null when the document does not exist. */
export function useDoc<T>(path: string | null, attempt = 0): Loaded<T | null> {
  const [state, setState] = useState<Loaded<T | null> & { path: string | null }>({ data: undefined, error: '', path });
  useEffect(() => {
    setState({ data: undefined, error: '', path });
    if (!path) return;
    return backend.watchDoc<T>(path, (data) => setState({ data, error: '', path }), (e) => setState({ data: undefined, error: e.message, path }));
  }, [path, attempt]);
  // Never hand one document's data to a screen that has just asked for another.
  return state.path === path ? state : { data: undefined, error: '' };
}

export function useRows<T>(collection: string | null, where: Where[] = [], attempt = 0): Loaded<Row<T>[]> {
  const key = collection && JSON.stringify([collection, where]);
  const [state, setState] = useState<Loaded<Row<T>[]> & { key: string | null }>({ data: undefined, error: '', key });
  useEffect(() => {
    setState({ data: undefined, error: '', key });
    if (!key) return;
    const [name, filters] = JSON.parse(key) as [string, Where[]];
    return backend.watchQuery<T>(name, filters, (data) => setState({ data, error: '', key }), (e) => setState({ data: undefined, error: e.message, key }));
  }, [key, attempt]);
  return state.key === key ? state : { data: undefined, error: '' };
}

export interface MyQuest { p: Participation; squad: Squad | undefined; progress: Progress }

interface Session {
  uid: string | null | undefined;
  user: User | null | undefined;
  quests: Quest[] | undefined;
  mine: MyQuest[];
  squads: Row<Squad>[];
  now: number;
  error: string;
  retry: () => void;
}
const Context = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [uid, setUid] = useState<string | null | undefined>(undefined);
  const [now, setNow] = useState(Date.now());
  const [attempt, setAttempt] = useState(0);
  useEffect(() => backend.onUser(setUid), []);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20_000);
    return () => clearInterval(t);
  }, []);
  const user = useDoc<User>(uid ? `users/${uid}` : null, attempt);
  const quests = useRows<Quest>(uid ? 'quests' : null, [], attempt);
  const parts = useRows<Participation>(uid ? 'participations' : null, [['uid', '==', uid]], attempt);
  const squads = useRows<Squad>(uid ? 'squads' : null, [['everIds', 'array-contains', uid]], attempt);

  const value = useMemo<Session>(() => ({
    uid, now,
    user: user.data,
    quests: quests.data?.map((r) => r.data),
    squads: squads.data ?? [],
    mine: (parts.data ?? [])
      .map(({ data: p }) => {
        const squad = squads.data?.find((s) => s.id === p.squadId)?.data;
        return { p, squad, progress: progressOf(p, squad, now) };
      })
      .sort((a, b) => (b.p.submittedAt ?? b.p.joinedAt) - (a.p.submittedAt ?? a.p.joinedAt)),
    error: user.error || quests.error || parts.error || squads.error,
    retry: () => setAttempt((n) => n + 1),
  }), [uid, now, user, quests, parts, squads]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSession() {
  const session = useContext(Context);
  if (!session) throw new Error('useSession needs a SessionProvider');
  return session;
}

/** For screens that only render once someone is signed in with a profile. */
export function useMe() {
  const session = useSession();
  return { ...session, uid: session.uid!, user: session.user! };
}
