// Runs against the Firebase emulators: npm run test:live
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { deleteApp, type FirebaseApp, initializeApp } from 'firebase/app';
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, query, setDoc, terminate, where } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { QUESTS } from '../src/core/catalogue';
import { liveQuests } from '../src/core/rules';

const apps: FirebaseApp[] = [];
async function person(name: string) {
  const app = initializeApp({ apiKey: 'demo', projectId: 'demo-mcq' }, name);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  const functions = getFunctions(app, 'europe-west2');
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  const { user } = await createUserWithEmailAndPassword(auth, `${name}@example.com`, 'password1');
  const api = httpsCallable<object, any>(functions, 'api');
  const call = async (action: string, input: object = {}) => (await api({ action, input })).data;
  await call('createProfile', { name, interests: ['art'], adult: true });
  return { uid: user.uid, db, auth, call };
}
const denied = (p: Promise<unknown>) => assert.rejects(p, (e: any) => e.code === 'permission-denied');
type Person = Awaited<ReturnType<typeof person>>;
let ann: Person, ben: Person, cat: Person;
const quest = liveQuests(QUESTS, Date.now()).weekly.find((q) => q.formats.includes('pair'))!;

before(async () => {
  [ann, ben, cat] = await Promise.all(['ann', 'ben', 'cat'].map(person));
});
after(async () => {
  for (const p of [ann, ben, cat]) await terminate(p.db);
  await Promise.all(apps.map(deleteApp));
});

test('clients cannot write, or read other people', async () => {
  await denied(setDoc(doc(ann.db, `users/${ann.uid}`), { xp: 9999 }, { merge: true }));
  await denied(getDoc(doc(ann.db, `users/${ben.uid}`)));
  await denied(getDocs(collection(ann.db, 'participations')));
  await denied(getDocs(collection(ann.db, 'reports')));
  await denied(getDocs(collection(ann.db, 'events')));
  assert.equal((await getDocs(collection(ann.db, 'quests'))).size, QUESTS.length);
});

test('two people joining at the same moment are matched, and outsiders see nothing', async () => {
  await Promise.all([ann, ben].map((p) => p.call('join', { questId: quest.id, format: 'pair' })));
  const mine = await getDocs(query(collection(ann.db, 'participations'), where('uid', '==', ann.uid)));
  const { squadId } = mine.docs[0].data();
  const squad = (await getDoc(doc(ann.db, `squads/${squadId}`))).data()!;
  assert.deepEqual([...squad.memberIds].sort(), [ann.uid, ben.uid].sort());
  await ann.call('sendMessage', { squadId, text: 'hello' });
  assert.equal((await getDocs(collection(ben.db, `squads/${squadId}/messages`))).size, 1);
  await denied(getDoc(doc(cat.db, `squads/${squadId}`)));
  await denied(getDocs(collection(cat.db, `squads/${squadId}/messages`)));

  await assert.rejects(ann.call('complete', { participationId: mine.docs[0].id }), /only just joined/);
  await ann.call('report', { squadId, target: ben.uid, category: 'spam' });
  await ann.call('block', { target: ben.uid });
  await denied(getDocs(collection(ann.db, `squads/${squadId}/messages`)));
  await assert.rejects(ben.call('sendMessage', { squadId, text: 'still there?' }), /opens when/);
});

test('moderator actions are refused from the app', async () => {
  await assert.rejects(cat.call('resolveReport', { reportId: 'x', suspend: true }), /Moderators/);
});

test('deleting an account removes the profile and the sign-in', async () => {
  await cat.call('deleteAccount');
  await cat.auth.signOut();
  await assert.rejects(signInWithEmailAndPassword(cat.auth, 'cat@example.com', 'password1'));
});
