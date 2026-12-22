import assert from "node:assert/strict";
import { test } from "node:test";
import { type AlertState, decide, NOTHING_SENT, parseWatches, writeEmail } from "../lib/alerts/decide.ts";
import type { Train } from "../lib/live/types.ts";

const train = (late: number | null = 0, over: Partial<Train> = {}): Train => ({
  id: "P1:2026-07-01", headcode: "9M07", operatorCode: "TP", operatorName: "TransPennine Express",
  terminus: "Liverpool Lime Street",
  departure: {
    planned: "2026-07-01T06:00:00.000Z",
    live: late === null ? null : new Date(Date.parse("2026-07-01T06:00:00Z") + late * 60_000).toISOString(),
    happened: false,
  },
  arrival: null, platform: { name: "3", changed: false },
  cancelled: false, arrivalCancelled: false, reason: null, atPlatform: false, ...over,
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
  const plat = (name: string, changed: boolean) => train(0, { platform: { name, changed } });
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
    { from: "NCL", to: "YRK", time: "07:00" }, { from: "YRK", to: "NCL", time: "17:05" },
  ]);
  for (const bad of ["NCL-YRK 7:00", "NCL-YRK 25:00", "NCL-XXX 07:00", "NCL-NCL 07:00", "07:00"]) {
    assert.throws(() => parseWatches(bad, known), /ALERT_TRAINS/);
  }
});

test("email gives UK times and other trains", () => {
  const email = writeEmail({ from: "NCL", to: "YRK", time: "07:00" }, { from: "Newcastle", to: "York" },
    [{ headline: "cancelled", detail: "Shortage of train crew" }], train(null, { cancelled: true }), [train(20)], "https://x.test");
  assert.equal(email.subject, "07:00 Newcastle to York: cancelled");
  assert.match(email.text, /Shortage of train crew[\s\S]*07:20 TransPennine Express/);
});
