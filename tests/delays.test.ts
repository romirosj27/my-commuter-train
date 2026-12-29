import assert from "node:assert/strict";
import { test } from "node:test";
import { REGIONS, WATCHED } from "../lib/delays/regions.ts";
import { byRegion, railDay } from "../lib/delays/worst.ts";
import { LONDON_BOX, MAP_HEIGHT, MAP_WIDTH, SPOTS } from "../lib/delays/britain.ts";
import { countAt, hourOf, levelOf } from "../lib/delays/tally.ts";
import { type RttLineUpService, stationDay } from "../lib/live/rtt.ts";
import type { Delay } from "../lib/live/types.ts";

const NOW = Date.parse("2026-07-01T12:00:00Z");
const iso = (minutes: number) => new Date(NOW + minutes * 60_000).toISOString();

/** Due at Leeds `due` minutes from now, and `late` minutes late. */
const train = (id: string, due: number, late: number, over: { meta?: object; data?: object; happened?: boolean } = {}): RttLineUpService => ({
  scheduleMetadata: { identity: id, departureDate: "2026-07-01", operator: { code: "TP", name: "TPE" }, inPassengerService: true, modeType: "TRAIN", ...over.meta },
  temporalData: {
    arrival: { scheduleAdvertised: iso(due), [over.happened === false ? "realtimeForecast" : "realtimeActual"]: iso(due + late) },
    scheduledCallType: "ADVERTISED_OPEN", displayAs: "CALL", ...over.data,
  },
  origin: [{ location: { description: "Hull" } }], destination: [{ location: { description: "Liverpool" } }],
});
const worst = (...trains: RttLineUpService[]) => stationDay(trains, "Leeds", NOW).worst;

test("finds the most delayed train at a station", () => {
  const found = worst(train("a", -200, 12), train("b", -180, 47), train("c", -100, -3))!;
  assert.deepEqual([found.id, found.late, found.from, found.to, found.at, found.stage], ["b:2026-07-01", 47, "Hull", "Liverpool", "Leeds", "arrived"]);
  assert.equal(worst(train("a", -60, 0), train("b", -60, -2)), null);
  assert.equal(worst(), null);
});

test("counts only passenger trains that stop", () => {
  assert.equal(worst(
    train("empty", -200, 90, { meta: { inPassengerService: false } }),
    train("unknown", -200, 90, { meta: { inPassengerService: undefined } }),
    train("bus", -200, 90, { meta: { modeType: "REPLACEMENT_BUS" } }),
    train("passing", -200, 90, { data: { scheduledCallType: null } }),
    train("staff", -200, 90, { data: { scheduledCallType: "OPERATIONAL_ONLY" } }),
    train("cancelled", -200, 90, { data: { displayAs: "CANCELLED" } }),
    train("wrong", -900, 800),
    train("real", -200, 8),
  )?.id, "real:2026-07-01");
});

test("believes a forecast only for a train that's overdue", () => {
  assert.equal(worst(train("later", 30, 60, { happened: false })), null);
  assert.equal(worst(train("never reported", -300, 60, { happened: false })), null);
  assert.equal(worst(train("overdue", -20, 60, { happened: false }))?.stage, "expected");
});

test("the day runs from 2am, UK time", () => {
  assert.equal(railDay(Date.parse("2026-07-01T00:30:00Z")), "2026-06-30"); // 1.30am in summer
  assert.equal(railDay(Date.parse("2026-07-01T01:30:00Z")), "2026-07-01");
  assert.equal(railDay(Date.parse("2026-12-01T01:30:00Z")), "2026-11-30");
});

test("puts the worst region first and doesn't claim what it hasn't checked", () => {
  const delay = (late: number) => ({ late }) as Delay;
  const list = byRegion([
    { code: "LDS", at: 2_000, worst: delay(20) }, { code: "SHF", at: 1_000, worst: delay(35) },
    { code: "NCL", at: 1_000, worst: delay(60) }, { code: "MAN", at: 1_000, worst: delay(4) }, { code: "PRE", at: 1_000, worst: null },
  ]);
  assert.equal(list.length, REGIONS.length);
  assert.deepEqual(list.slice(0, 2).map((r) => [r.region, r.worst?.late, r.checkedAt]), [
    ["North East", 60, null], ["Yorkshire and the Humber", 35, new Date(1_000).toISOString()],
  ]);
  const northWest = list.find((r) => r.region === "North West")!;
  assert.deepEqual([northWest.worst, Boolean(northWest.checkedAt)], [null, true]); // 4 minutes isn't news
  assert.equal(new Set(WATCHED).size, WATCHED.length);
});

test("counts each hour's late and cancelled trains, by when they were due", () => {
  // Midday UTC is 1pm in the UK in July.
  const day = stationDay([
    train("a", -170, 90), train("b", -165, 4), train("c", -160, 0, { data: { displayAs: "CANCELLED" } }),
    train("d", -30, 6), train("e", 20, 0, { happened: false }), train("bus", -30, 90, { meta: { modeType: "BUS" } }),
  ], "Leeds", NOW);
  assert.deepEqual(day.hours, [
    { hour: 10, trains: 3, late: 1, cancelled: 1 }, { hour: 12, trains: 1, late: 1, cancelled: 0 },
  ]);
  assert.deepEqual([day.latest.trains, day.latest.late], [1, 1]);
  assert.deepEqual(day.trains.map((t) => [t.id.split(":")[0], t.late]), [["a", 90], ["c", null], ["d", 6]]);
});

test("a train cancelled only from here on still arrived", () => {
  const ends = train("ends", -60, 10);
  ends.temporalData!.departure = { scheduleAdvertised: iso(-55), isCancelled: true };
  const day = stationDay([ends], "Leeds", NOW);
  assert.deepEqual([day.hours[0].late, day.hours[0].cancelled], [1, 0]);
});

test("hours after midnight belong to the day before", () => {
  assert.equal(hourOf(Date.parse("2026-12-01T00:30:00Z")), 24);
  assert.equal(hourOf(Date.parse("2026-12-01T02:00:00Z")), 2);
});

test("one bad train in a quiet hour isn't a meltdown", () => {
  const level = (trains: number, late: number, cancelled = 0) => levelOf({ hour: 9, trains, late, cancelled });
  assert.deepEqual([level(1, 1), level(4, 1, 1), level(10, 2), level(10, 1), level(0, 0), levelOf(null)], ["some", "bad", "some", "good", "none", "none"]);
});

test("an old check doesn't pass for the latest", () => {
  const latest = { hour: 9, trains: 3, late: 0, cancelled: 0 };
  const seen = { code: "LDS", name: "Leeds", hours: [latest], latest, checkedAt: iso(-200) };
  assert.equal(countAt(seen, null, NOW), null);
  assert.equal(countAt(seen, 9, NOW), latest);
  assert.equal(countAt({ ...seen, checkedAt: iso(-20) }, null, NOW), latest);
});

test("every watched station has its own place on the map", () => {
  assert.deepEqual(Object.keys(SPOTS).sort(), [...WATCHED].sort());
  const spots = Object.values(SPOTS);
  for (const [i, a] of spots.entries()) {
    assert.ok(a.x > 0 && a.x < MAP_WIDTH && a.y > 0 && a.y < MAP_HEIGHT);
    for (const b of spots.slice(i + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 14, `${a.town} and ${b.town}`);
  }
  assert.ok(["KGX", "EUS", "PAD", "WAT"].every((c) => SPOTS[c].y < LONDON_BOX.y + LONDON_BOX.height));
});
