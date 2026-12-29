import assert from "node:assert/strict";
import { test } from "node:test";
import { toMessage } from "../lib/alerts/message.ts";
import { type AlertState, decide, NOTHING_SENT, parseWatches, writeEmail } from "../lib/alerts/decide.ts";
import { claimNote, tomorrowNote } from "../lib/alerts/notes.ts";
import type { DayTrain } from "../lib/live/rtt.ts";
import type { Train } from "../lib/live/types.ts";

const train = (late: number | null = 0, over: Partial<Train> = {}): Train => ({
  id: "P1:2026-07-01", headcode: "9M07", operatorCode: "TP", operatorName: "TransPennine Express",
  terminus: "Liverpool Lime Street",
  departure: {
    planned: "2026-07-01T06:00:00.000Z",
    live: late === null ? null : new Date(Date.parse("2026-07-01T06:00:00Z") + late * 60_000).toISOString(),
    happened: false,
  },
  arrival: null, platform: { name: "3", changed: false, confirmed: true },
  cancelled: false, arrivalCancelled: false, reason: null, atPlatform: false, carriages: null, ...over,
});

/** Runs a morning of checks and returns the headlines each one would email. */
function run(...checks: (Train | null)[]) {
  let state: AlertState = NOTHING_SENT;
  return checks.map((t) => {
    const result = decide(t, state, "York");
    state = result.state;
    return result.changes.map((c) => c.headline);
  });
}

test("stays quiet while the train is on time, slightly late or has no report", () => {
  assert.deepEqual(run(train(), train(4), train(null), train(1)), [[], [], [], []]);
});

test("reports a delay once, then only when it grows by 5 or recovers", () => {
  assert.deepEqual(
    run(train(6), train(6), train(9), train(12), train(10), train(4), train(0), train(0)),
    [["6 min late"], [], [], ["12 min late"], [], ["now only 4 min late"], ["back on time"], []],
  );
});

test("notices a slow slide back to on time after a small delay", () => {
  assert.deepEqual(run(train(5), train(3), train(2)), [["5 min late"], [], ["now only 2 min late"]]);
});

test("reports a cancellation once, and a reinstatement", () => {
  const off = train(null, { cancelled: true });
  assert.deepEqual(run(off, off, null, train()), [["cancelled"], [], [], ["running again after being cancelled"]]);
});

test("reports platform changes, including back again", () => {
  const plat = (name: string, changed: boolean) => train(0, { platform: { name, changed, confirmed: true } });
  assert.deepEqual(run(plat("3", false), plat("4", true), plat("4", true), plat("3", false)),
    [[], ["now from platform 4"], [], ["now from platform 3"]]);
  assert.deepEqual(run(plat("4", true)), [["now from platform 4"]]);
});

test("reports a missing train once, and its return", () => {
  assert.deepEqual(run(null, null, train()), [["not in today's live times"], [], ["back in the live times"]]);
});

test("reports a dropped stop once, and its return", () => {
  const skips = train(0, { arrivalCancelled: true });
  assert.deepEqual(run(skips, skips, train()), [["no longer stopping at York"], [], ["stopping at York again"]]);
});

test("reads ALERT_TRAINS and rejects mistakes", () => {
  const known = (c: string) => ["NCL", "YRK"].includes(c);
  assert.deepEqual(parseWatches("ncl-yrk 07:00, YRK-NCL 17:05", known), [
    { from: "NCL", to: "YRK", time: "07:00", days: [1, 2, 3, 4, 5] }, { from: "YRK", to: "NCL", time: "17:05", days: [1, 2, 3, 4, 5] },
  ]);
  for (const bad of ["NCL-YRK 7:00", "NCL-YRK 25:00", "NCL-XXX 07:00", "NCL-NCL 07:00", "07:00"]) {
    assert.throws(() => parseWatches(bad, known), /ALERT_TRAINS/);
  }
});

test("email gives UK times and other trains", () => {
  const email = writeEmail({ from: "NCL", to: "YRK", time: "07:00", days: [1] }, { from: "Newcastle", to: "York" },
    [{ headline: "cancelled", detail: "Shortage of train crew" }], train(null, { cancelled: true }), [train(20)], "https://x.test");
  assert.equal(email.subject, "07:00 Newcastle to York: cancelled");
  assert.match(email.text, /Shortage of train crew[\s\S]*Plan B[\s\S]*07:20 TransPennine Express/);
});

test("warns once about a late incoming train, and not on top of a reported delay", () => {
  const incoming = { from: "Liverpool", at: "Newcastle", late: 15, arrives: "2026-07-01T06:06:00.000Z", knockOn: 11 };
  const first = decide(train(), NOTHING_SENT, "York", incoming);
  assert.deepEqual(first.changes.map((c) => c.headline), ["may leave late"]);
  assert.deepEqual(decide(train(), first.state, "York", incoming).changes, []);
  assert.deepEqual(decide(train(8), NOTHING_SENT, "York", incoming).changes.map((c) => c.headline), ["8 min late"]);
  assert.deepEqual(decide(train(), NOTHING_SENT, "York", { ...incoming, knockOn: 2 }).changes, []);
});

const dayTrain = (time: string, over: Partial<DayTrain> = {}): DayTrain => ({
  time, operatorCode: "TP", operatorName: "TransPennine Express", platform: null,
  carriages: null, cancelled: false, arrivedLate: null, ...over,
});

test("evening check mentions claims only past the company's limit", () => {
  const note = (over: Partial<DayTrain>) => claimNote(dayTrain("07:00", over), "07:00 to York");
  assert.equal(note({ arrivedLate: 14 }), null);
  assert.match(note({ arrivedLate: 15 })!, /15 min late/);
  assert.equal(note({ arrivedLate: 15, operatorCode: "GR" }), null);
  assert.match(note({ cancelled: true })!, /cancelled/);
  assert.equal(note({}), null);
});

test("evening check spots tomorrow's missing or cancelled train and lists ones near it", () => {
  const near = [dayTrain("06:10"), dayTrain("06:52"), dayTrain("07:30"), dayTrain("09:00")];
  assert.equal(tomorrowNote([dayTrain("07:00")], "07:00", "07:00 to York"), null);
  const note = tomorrowNote(near, "07:00", "07:00 to York")!;
  assert.match(note, /isn't in tomorrow's timetable/);
  assert.match(note, /06:10[\s\S]*06:52[\s\S]*07:30/);
  assert.doesNotMatch(note, /09:00/);
  assert.match(tomorrowNote([dayTrain("07:00", { cancelled: true })], "07:00", "x")!, /cancelled/);
  assert.match(tomorrowNote([], "07:00", "x")!, /No direct trains/);
});

test("a notification drops the repeated line and the link", () => {
  const alert = { subject: "07:00 Newcastle to York: Cancelled", text: "07:00 Newcastle to York: Cancelled.\nTrain crew\n\nPlan B, quickest first:\n07:12 LNER\n\nLive times: https://x.example" };
  assert.deepEqual(toMessage(alert), { title: alert.subject, body: "Train crew\nPlan B, quickest first:\n07:12 LNER" });
  assert.equal(toMessage({ subject: "a", text: "b".repeat(5000) }).body.length, 600);
});
