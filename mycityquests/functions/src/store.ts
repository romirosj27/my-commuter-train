import { randomUUID } from 'node:crypto';
import type { Firestore, Query } from 'firebase-admin/firestore';
import type { Tx } from '../../src/core/db';
import { runAction } from '../../src/core/engine';

/** Runs one engine action inside a Firestore transaction. */
export function runOnFirestore(db: Firestore, uid: string, action: string, input: unknown, moderator = false) {
  return db.runTransaction((t) => {
    const tx: Tx = {
      get: async <T,>(path: string) => (await t.get(db.doc(path))).data() as T | undefined,
      find: async <T,>(collection: string, where: Parameters<Tx['find']>[1]) => {
        const q = where.reduce<Query>((acc, [f, op, v]) => acc.where(f, op, v), db.collection(collection));
        return (await t.get(q)).docs.map((d) => ({ id: d.id, data: d.data() as T }));
      },
      set: (path, data) => void t.set(db.doc(path), JSON.parse(JSON.stringify(data))),
      del: (path) => void t.delete(db.doc(path)),
    };
    return runAction(tx, { uid, now: Date.now(), newId: randomUUID, moderator }, action, input);
  });
}
