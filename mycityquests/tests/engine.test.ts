import assert from 'node:assert/strict';
import test from 'node:test';
import { QUESTS } from '../src/core/catalogue';
import { MemoryDb } from '../src/core/db';
import { type ActionName, runAction } from '../src/core/engine';
import { CONFIG, levelFor, liveQuests, participationId, periodOf, progressOf, questState, streakWeeks } from '../src/core/rules';
import { DAY, currentPeriod, dayNumber, dayStart, weekday } from '../src/core/time';
import type { Message, Participation, Quest, Squad, User } from '../src/core/types';

const MONDAY = Date.UTC(2026, 11, 21, 10);
const q = (over: Partial<Quest>): Quest => ({ ...QUESTS.find((x) => x.cadence === 'weekly')!, ...over });

function world(quests: Quest[] = [q({ id: 'w1', xp: 100, area: 'quayside' }), q({ id: 'w2', xp: 50, area: 'quayside' })]) {
  const db = new MemoryDb(Object.fromEntries(quests.map((x) => [`quests/${x.id}`, x])));
  let n = 0;
  const w = {
    db, now: MONDAY,
    act: (uid: string, name: ActionName, input: object = {}, moderator = false) =>
      db.run((tx) => runAction(tx, { uid, now: w.now, newId: () => `id${n++}`, moderator }, name, input)) as Promise<any>,
    user: (uid: string) => db.get<User>(`users/${uid}`)!,
    pid: (uid: string, quest = quests[0]) => participationId(uid, quest.id, periodOf(quest, w.now).key),
    part: (uid: string, quest = quests[0]) => db.get<Participation>(`participations/${w.pid(uid, quest)}`)!,
    squad: (uid: string) => db.get<Squad>(`squads/${w.part(uid).squadId}`)!,
    async people(...uids: string[]) {
      for (const uid of uids) await w.act(uid, 'createProfile', { name: `Name ${uid}`, interests: ['art'], adult: true });
    },
    tick: (min: number) => void (w.now += min * 60_000),
  };
  return w;
}

test('UK days and weeks respect British Summer Time', () => {
  assert.equal(dayStart(dayNumber(Date.UTC(2026, 6, 1, 12))), Date.UTC(2026, 5, 30, 23));
  assert.equal(dayStart(dayNumber(MONDAY)), Date.UTC(2026, 11, 21));
  assert.equal(weekday(dayNumber(MONDAY)), 1);
  assert.equal(currentPeriod('weekly', MONDAY).endsAt, Date.UTC(2026, 11, 28));
  // Clocks change on 29 March and 25 October 2026: 23 and 25 hour days.
  const spring = dayNumber(Date.UTC(2026, 2, 29, 12));
  assert.equal(dayStart(spring + 1) - dayStart(spring), 23 * 3_600_000);
  const autumn = dayNumber(Date.UTC(2026, 9, 25, 12));
  assert.equal(dayStart(autumn + 1) - dayStart(autumn), 25 * 3_600_000);
});

test('the catalogue is complete and always fills the feed', () => {
  assert.equal(new Set(QUESTS.map((x) => x.id)).size, QUESTS.length);
  const seen = new Set<string>();
  for (let d = 0; d < 70; d++) {
    const live = liveQuests(QUESTS, MONDAY + d * DAY);
    assert.equal(new Set(live.daily).size, CONFIG.dailyCount);
    assert.equal(new Set(live.weekly).size, CONFIG.weeklyCount);
    [...live.daily, ...live.weekly].forEach((x) => seen.add(x.id));
  }
  assert.equal(seen.size, QUESTS.length, 'every quest gets a turn');
  for (const x of QUESTS) assert.ok(x.access && x.safety && x.steps.length && x.formats.length, x.id);
});

test('profile needs a name, an interest and age confirmation', async () => {
  const w = world();
  await assert.rejects(w.act('a', 'createProfile', { name: 'Al', interests: ['art'] }), /18/);
  await assert.rejects(w.act('a', 'createProfile', { name: 'Al', interests: ['toString'], adult: true }), /interest/);
  await assert.rejects(w.act('a', 'join', { questId: 'w1', format: 'solo' }), /profile/);
});

test('solo quest awards XP exactly once', async () => {
  const w = world();
  await w.people('a');
  await w.act('a', 'join', { questId: 'w1', format: 'solo' });
  await assert.rejects(w.act('a', 'join', { questId: 'w1', format: 'solo' }), /already joined/);
  await assert.rejects(w.act('a', 'complete', { participationId: w.pid('a') }), /only just joined/);
  w.tick(10);
  const both = await Promise.all([1, 2].map(() => w.act('a', 'complete', { participationId: w.pid('a') })));
  assert.deepEqual(both.map((r) => r.status), ['completed', 'completed']);
  assert.equal(w.user('a').xp, 125);
  assert.deepEqual(w.part('a').xpLines!.map((l) => l.xp), [100, 25]);
  assert.deepEqual(w.user('a').areas, ['quayside']);
  await assert.rejects(w.act('a', 'join', { questId: 'w1', format: 'solo' }), /already joined/);
  assert.equal(levelFor(125).level, 2);
});

test('nobody can act on another person’s quest', async () => {
  const w = world();
  await w.people('a', 'b');
  await w.act('a', 'join', { questId: 'w1', format: 'solo' });
  w.tick(10);
  await assert.rejects(w.act('b', 'complete', { participationId: w.pid('a') }), /couldn't find/);
  await assert.rejects(w.act('b', 'complete', { participationId: '../users/a' }), /not valid/);
  await assert.rejects(w.act('b', 'reviewCompletion', { participationId: w.pid('a'), accept: true }), /Moderators/);
});

test('pairs match, chat, and a leaver puts the other back to waiting', async () => {
  const w = world();
  await w.people('a', 'b', 'c');
  await w.act('a', 'join', { questId: 'w1', format: 'pair' });
  assert.equal(progressOf(w.part('a'), w.squad('a'), w.now), 'waiting');
  await assert.rejects(w.act('a', 'sendMessage', { squadId: w.part('a').squadId, text: 'hi' }), /opens when/);
  await w.act('b', 'join', { questId: 'w1', format: 'pair' });
  await w.act('c', 'join', { questId: 'w1', format: 'pair' });
  assert.equal(w.part('a').squadId, w.part('b').squadId);
  assert.notEqual(w.part('a').squadId, w.part('c').squadId);
  await w.act('a', 'sendMessage', { squadId: w.part('a').squadId, text: 'hi' });
  await assert.rejects(w.act('c', 'sendMessage', { squadId: w.part('a').squadId, text: 'hi' }), /no longer/);
  await w.act('b', 'leave', { participationId: w.pid('b') });
  assert.equal(progressOf(w.part('a'), w.squad('a'), w.now), 'waiting');
  w.tick(10);
  await assert.rejects(w.act('a', 'complete', { participationId: w.pid('a') }), /isn't matched/);
  await w.act('a', 'goSolo', { participationId: w.pid('a') });
  await w.act('a', 'complete', { participationId: w.pid('a') });
  assert.equal(w.user('a').completed, 1);
});

test('squads start at 3, cap at 4, and close once someone finishes', async () => {
  const w = world();
  await w.people('a', 'b', 'c', 'd', 'e');
  for (const u of ['a', 'b', 'c']) await w.act(u, 'join', { questId: 'w1', format: 'squad' });
  assert.ok(w.squad('a').ready && w.squad('a').open);
  w.tick(10);
  await w.act('a', 'complete', { participationId: w.pid('a') });
  await w.act('d', 'join', { questId: 'w1', format: 'squad' });
  assert.notEqual(w.part('d').squadId, w.part('a').squadId);
  await w.act('b', 'leave', { participationId: w.pid('b') });
  await w.act('c', 'complete', { participationId: w.pid('c') });
  assert.equal(w.user('c').completed, 1, 'a leaver after the finish does not strand others');
});

test('an unmatched wait times out and can be extended', async () => {
  const w = world();
  await w.people('a', 'b');
  await w.act('a', 'join', { questId: 'w1', format: 'pair' });
  w.tick(25 * 60);
  assert.equal(progressOf(w.part('a'), w.squad('a'), w.now), 'unmatched');
  await w.act('b', 'join', { questId: 'w1', format: 'pair' });
  assert.notEqual(w.part('a').squadId, w.part('b').squadId);
  await w.act('a', 'keepWaiting', { participationId: w.pid('a') });
  assert.equal(progressOf(w.part('a'), w.squad('a'), w.now), 'waiting');
});

test('blocking ends contact, keeps the quest and prevents rematching either way', async () => {
  const w = world();
  await w.people('a', 'b');
  for (const u of ['a', 'b']) await w.act(u, 'join', { questId: 'w1', format: 'pair' });
  const squadId = w.part('a').squadId!;
  await w.act('b', 'sendMessage', { squadId, text: 'rude' });
  await w.act('a', 'report', { squadId, target: 'b', category: 'harassment' });
  const [report] = w.db.find<{ messages: Message[] }>('reports', []);
  assert.equal(report.data.messages[0].text, 'rude');
  await w.act('a', 'block', { target: 'b' });
  assert.equal(w.part('a').format, 'solo');
  assert.ok(!w.db.get<Squad>(`squads/${squadId}`)!.memberIds.includes('a'));
  w.tick(1);
  await assert.rejects(w.act('b', 'sendMessage', { squadId, text: 'again' }), /opens when/);
  for (const u of ['a', 'b']) await w.act(u, 'join', { questId: 'w2', format: 'pair' });
  const w2 = w.db.get<Quest>('quests/w2')!;
  assert.notEqual(w.part('a', w2).squadId, w.part('b', w2).squadId);
  await assert.rejects(w.act('a', 'block', { target: 'stranger' }), /been in a squad/);
});

test('a sixth completion in a day waits for review and pays once', async () => {
  const five = Array.from({ length: 5 }, (_, i) => q({ id: `w${i}`, xp: 10, area: 'quayside' }));
  const extra = q({ id: 'day', cadence: 'daily', xp: 10, area: 'quayside', days: undefined });
  const w = world([...five, extra]);
  await w.people('a');
  for (const x of [...five, extra]) await w.act('a', 'join', { questId: x.id, format: 'solo' });
  w.tick(10);
  for (const x of five) await w.act('a', 'complete', { participationId: w.pid('a', x) });
  const last = { participationId: w.pid('a', extra) };
  assert.equal((await w.act('a', 'complete', last)).status, 'pending');
  assert.equal(w.user('a').xp, 75);
  await w.act('mod', 'reviewCompletion', { ...last, accept: true }, true);
  await assert.rejects(w.act('mod', 'reviewCompletion', { ...last, accept: true }, true), /Already/);
  assert.equal(w.user('a').xp, 85);
});

test('weekly streak grows, holds, and resets after a missed week', async () => {
  const w = world();
  await w.people('a');
  const go = async (id: string) => {
    await w.act('a', 'join', { questId: id, format: 'solo' });
    w.tick(10);
    await w.act('a', 'complete', { participationId: w.pid('a', w.db.get<Quest>(`quests/${id}`)!) });
  };
  await go('w1');
  await go('w2');
  assert.equal(streakWeeks(w.user('a'), w.now), 1);
  w.tick(7 * 24 * 60);
  assert.equal(streakWeeks(w.user('a'), w.now), 1);
  await go('w1');
  assert.equal(streakWeeks(w.user('a'), w.now), 2);
  w.tick(14 * 24 * 60);
  assert.equal(streakWeeks(w.user('a'), w.now), 0);
  await go('w1');
  assert.equal(streakWeeks(w.user('a'), w.now), 1);
});

test('capacity, pausing and expiry are enforced', async () => {
  const small = q({ id: 'small', capacity: 1 });
  const w = world([small, q({ id: 'off', paused: true })]);
  await w.people('a', 'b');
  await w.act('a', 'join', { questId: 'small', format: 'solo' });
  await assert.rejects(w.act('b', 'join', { questId: 'small', format: 'solo' }), /full/);
  await assert.rejects(w.act('b', 'join', { questId: 'off', format: 'solo' }), /paused/);
  await w.act('a', 'leave', { participationId: w.pid('a') });
  await w.act('b', 'join', { questId: 'small', format: 'solo' });
  const pid = w.pid('b');
  w.tick(8 * 24 * 60);
  await assert.rejects(w.act('b', 'complete', { participationId: pid }), /ended/);
  assert.equal(questState(QUESTS[0], [], 0, w.now), 'expired');
});

test('feedback gives kudos to squadmates only, once', async () => {
  const w = world();
  await w.people('a', 'b', 'c');
  for (const u of ['a', 'b']) await w.act(u, 'join', { questId: 'w1', format: 'pair' });
  w.tick(10);
  await w.act('a', 'complete', { participationId: w.pid('a') });
  const input = { participationId: w.pid('a'), rating: 3, kudos: { a: 'friendly', b: 'friendly', c: 'friendly' } };
  await w.act('a', 'feedback', input);
  await w.act('a', 'feedback', input);
  assert.deepEqual([w.user('a').cred, w.user('b').cred, w.user('c').cred], [{}, { friendly: 1 }, {}]);
});

test('analytics is off by default and never carries the uid', async () => {
  const w = world();
  await w.people('a');
  await w.act('a', 'join', { questId: 'w1', format: 'solo' });
  assert.equal(w.db.find('events', []).length, 0);
  await w.act('a', 'updateProfile', { analytics: true });
  await w.act('a', 'track', { event: 'quest_viewed', questId: 'w1' });
  const events = w.db.find('events', []);
  assert.equal(events.length, 2);
  assert.ok(events.every((e) => !Object.values(e.data as object).includes('a')));
});

test('deleting an account removes the person everywhere but reports', async () => {
  const w = world();
  await w.people('a', 'b');
  for (const u of ['a', 'b']) await w.act(u, 'join', { questId: 'w1', format: 'pair' });
  const squadId = w.part('a').squadId!;
  await w.act('a', 'sendMessage', { squadId, text: 'hello' });
  await w.act('b', 'report', { squadId, target: 'a', category: 'spam' });
  await w.act('a', 'deleteAccount');
  const left = JSON.stringify(Object.entries(w.db.dump()).filter(([p]) => !p.startsWith('reports/')));
  assert.ok(!left.includes('Name a') && !left.includes('hello') && !left.includes('"a"'), left);
  assert.equal(w.db.find('reports', []).length, 1);
});

test('suspension removes access and squad membership', async () => {
  const w = world();
  await w.people('a', 'b');
  for (const u of ['a', 'b']) await w.act(u, 'join', { questId: 'w1', format: 'pair' });
  const { reportId } = await w.act('a', 'report', { squadId: w.part('a').squadId, target: 'b', category: 'unsafe' });
  await w.act('mod', 'resolveReport', { reportId, suspend: true }, true);
  await assert.rejects(w.act('b', 'join', { questId: 'w2', format: 'solo' }), /suspended/);
  assert.deepEqual(w.squad('a').memberIds, ['a']);
});
