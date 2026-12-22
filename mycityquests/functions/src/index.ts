import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { logger, setGlobalOptions } from 'firebase-functions/v2';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { QuestError } from '../../src/core/engine';
import { runOnFirestore } from './store';

initializeApp();
setGlobalOptions({ region: 'europe-west2', maxInstances: 10 });

export const api = onCall(async ({ auth, data }) => {
  if (!auth) throw new HttpsError('unauthenticated', 'Sign in first.');
  try {
    const result = await runOnFirestore(getFirestore(), auth.uid, String(data?.action), data?.input);
    if (data.action === 'deleteAccount') await getAuth().deleteUser(auth.uid);
    return result ?? null;
  } catch (e) {
    if (e instanceof QuestError) throw new HttpsError('failed-precondition', e.message);
    logger.error('action failed', { action: String(data?.action), error: String(e) });
    throw new HttpsError('internal', 'Something went wrong.');
  }
});

/** Chat messages are kept for 30 days, then deleted. */
export const purgeMessages = onSchedule({ schedule: 'every day 04:00', timeZone: 'Europe/London' }, async () => {
  const db = getFirestore();
  for (;;) {
    const old = await db.collectionGroup('messages').where('purgeAt', '<', Date.now()).limit(400).get();
    if (old.empty) return;
    const batch = db.batch();
    old.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
});
