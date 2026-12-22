// Operator tool. Needs admin credentials for the project (see docs/GO-LIVE.md).
//   npm run operator -- seed
//   npm run operator -- queue
//   npm run operator -- accept <participationId>    npm run operator -- reject <participationId>
//   npm run operator -- dismiss <reportId>          npm run operator -- suspend <reportId>
//   npm run operator -- pause <questId>             npm run operator -- resume <questId>
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { QUESTS } from '../../src/core/catalogue';
import { runOnFirestore } from './store';

initializeApp({ projectId: process.env.GCLOUD_PROJECT });
const db = getFirestore();
const [command, target = ''] = process.argv.slice(2);
const act = (action: string, input: object) => runOnFirestore(db, 'operator', action, input, true);

const commands: Record<string, () => Promise<unknown>> = {
  async seed() {
    const batch = db.batch();
    // merge keeps a quest paused if an operator paused it earlier
    QUESTS.forEach((q) => batch.set(db.doc(`quests/${q.id}`), q, { merge: true }));
    await batch.commit();
    console.log(`Seeded ${QUESTS.length} quests.`);
  },
  async queue() {
    const reports = await db.collection('reports').where('status', '==', 'open').get();
    const pending = await db.collection('participations').where('status', '==', 'pending').get();
    console.log(`${reports.size} open report(s)`);
    reports.forEach((d) => console.log(JSON.stringify({ reportId: d.id, ...d.data() }, null, 2)));
    console.log(`${pending.size} completion(s) to review`);
    pending.forEach((d) => console.log(d.id, d.data().title));
  },
  accept: () => act('reviewCompletion', { participationId: target, accept: true }),
  reject: () => act('reviewCompletion', { participationId: target, accept: false }),
  dismiss: () => act('resolveReport', { reportId: target, suspend: false }),
  suspend: () => act('resolveReport', { reportId: target, suspend: true }),
  pause: () => db.doc(`quests/${target}`).update({ paused: true }),
  resume: () => db.doc(`quests/${target}`).update({ paused: false }),
};

const run = commands[command];
if (!run) {
  console.error(`Commands: ${Object.keys(commands).join(', ')}`);
  process.exit(1);
}
run().then(() => console.log('Done.'), (e) => {
  console.error(String(e));
  process.exit(1);
});
