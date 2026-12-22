import AsyncStorage from '@react-native-async-storage/async-storage';
import { QUESTS } from '@/core/catalogue';
import { MemoryDb } from '@/core/db';
import { type ActionName, runAction } from '@/core/engine';
import { CONFIG } from '@/core/rules';
import type { Participation, Squad } from '@/core/types';
import type { Backend } from './types';

const KEY = 'mcq.demo.v1';
const ME = 'me';
const BOTS = [
  { uid: 'demo-robin', name: 'Robin (demo)', line: "Hi! I'm a simulated squadmate, so I can't really meet you. When shall we go?" },
  { uid: 'demo-ash', name: 'Ash (demo)', line: 'Also simulated, but keen. Shall we meet at the start point?' },
];
// Quests can be confirmed straight away in the demo, so the whole flow can be tried indoors.
const config = { ...CONFIG, minMinutes: 0 };
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
const later = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function createLocalBackend(): Backend {
  let signedIn = false;
  const userListeners = new Set<(uid: string | null) => void>();
  const announce = () => userListeners.forEach((l) => l(signedIn ? ME : null));

  const ready = (async () => {
    let saved: { signedIn?: boolean; docs?: Record<string, object> } = {};
    try {
      saved = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}');
    } catch {
      // Storage unavailable or unreadable: start fresh rather than fail to open.
    }
    signedIn = saved.signedIn === true;
    const quests = Object.fromEntries(QUESTS.map((q) => [`quests/${q.id}`, q]));
    const db = new MemoryDb({ ...saved.docs, ...quests });
    db.onCommit = () => void save(db);
    return db;
  })();

  async function save(db: MemoryDb) {
    try {
      await AsyncStorage.setItem(KEY, JSON.stringify({ signedIn, docs: db.dump() }));
    } catch {
      // The session still works, it just won't be remembered.
    }
  }

  const act = async (uid: string, name: ActionName, input: object = {}) =>
    (await ready).run((tx) => runAction(tx, { uid, now: Date.now(), newId, config }, name, input));

  async function fillSquad(p: Participation) {
    const db = await ready;
    const bots = BOTS.slice(0, p.format === 'pair' ? 1 : 2);
    let squadId = '';
    for (const bot of bots) {
      await later(2500);
      const mine = db.get<Participation>(`participations/${p.id}`);
      if (mine?.status !== 'joined' || !mine.squadId) return;
      const squad = db.get<Squad>(`squads/${mine.squadId}`);
      if (!squad || squad.memberIds.includes(bot.uid)) continue;
      try {
        await act(bot.uid, 'createProfile', { name: bot.name, interests: ['views'], adult: true });
        await act(bot.uid, 'join', { questId: p.questId, format: p.format });
        squadId = mine.squadId;
      } catch {
        // For example a bot the person blocked. They stay unmatched and can go solo.
      }
    }
    // Chat only opens once the group is complete, so the hellos come last.
    for (const bot of squadId ? bots : []) {
      await later(1000);
      await act(bot.uid, 'sendMessage', { squadId, text: bot.line }).catch(() => {});
    }
  }

  function live<T>(read: (db: MemoryDb) => T, cb: (value: T) => void) {
    let stop = () => {};
    let cancelled = false;
    ready.then((db) => {
      if (cancelled) return;
      let last = '';
      const push = () => {
        const value = read(db);
        const json = JSON.stringify(value);
        if (json !== last) cb(value);
        last = json;
      };
      stop = db.watch(push);
      push();
    });
    return () => {
      cancelled = true;
      stop();
    };
  }

  const enter = async () => {
    signedIn = true;
    await save(await ready);
    announce();
  };

  ready.then((db) => {
    db.find<Participation>('participations', [['uid', '==', ME], ['status', '==', 'joined']])
      .filter((r) => r.data.squadId).forEach((r) => void fillSquad(r.data));
  });

  return {
    mode: 'demo',
    onUser(cb) {
      userListeners.add(cb);
      ready.then(() => userListeners.has(cb) && cb(signedIn ? ME : null));
      return () => void userListeners.delete(cb);
    },
    signUp: enter,
    signIn: enter,
    resetPassword: async () => {},
    async signOut() {
      signedIn = false;
      await save(await ready);
      announce();
    },
    async call<T>(name: ActionName, input: object = {}) {
      const result = await act(ME, name, input);
      const db = await ready;
      if (name === 'join') {
        const p = db.get<Participation>(`participations/${(result as { participationId: string }).participationId}`)!;
        if (p.squadId) void fillSquad(p);
      }
      if (name === 'deleteAccount') await this.signOut();
      return result as T;
    },
    watchDoc: (path, cb) => live((db) => db.get<any>(path) ?? null, cb),
    watchQuery: (collection, where, cb) => live((db) => db.find<any>(collection, where), cb),
  };
}
