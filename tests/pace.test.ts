import assert from "node:assert/strict";
import { test } from "node:test";
import { boardEvery, journeyEvery, readAllowance, stretch } from "../lib/live/pace.ts";
import type { Train } from "../lib/live/types.ts";

const NOW = Date.parse("2026-12-23T07:00:00Z");
const leaving = (min: number) =>
  ({ departure: { planned: new Date(NOW + min * 60_000).toISOString(), live: null, happened: false } }) as Train;

test("checks more often as the train gets close", () => {
  assert.deepEqual([boardEvery(leaving(5), NOW), boardEvery(leaving(11), NOW), boardEvery(undefined, NOW)], [60_000, 180_000, 300_000]);
  assert.deepEqual([journeyEvery(10, false), journeyEvery(40, false), journeyEvery(null, false), journeyEvery(0, true)], [60_000, 120_000, 120_000, 600_000]);
});

test("slows down as RTT's allowance runs out, whichever limit is closest", () => {
  const left = (hour: number, day: number) => readAllowance(new Headers({
    "X-RateLimit-Limit-Hour": "100", "X-RateLimit-Remaining-Hour": String(hour),
    "X-RateLimit-Limit-Day": "1000", "X-RateLimit-Remaining-Day": String(day),
  }));
  assert.equal(stretch(left(90, 900)), 1);
  assert.equal(stretch(left(20, 900)), 3);
  assert.equal(stretch(left(90, 50)), 6);
  assert.equal(stretch(left(0, 900)), 6);
  assert.deepEqual(readAllowance(new Headers()), { hourLeft: null, dayLeft: null, share: 1 });
});
