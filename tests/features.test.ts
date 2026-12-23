import assert from "node:assert/strict";
import { test } from "node:test";
import { summarise } from "../lib/history/usual.ts";
import { canClaim, type Journey, settle, stats } from "../lib/journeys.ts";
import { addDays, isWeekday } from "../lib/live/clock.ts";
import { lastTrain, planB } from "../lib/live/planb.ts";
import { progress } from "../lib/live/progress.ts";
import { type DayTrain, incomingId, type RttService, toIncoming } from "../lib/live/rtt.ts";
import type { Stop, Train } from "../lib/live/types.ts";
import { isHomeward, readRoute, swapDirection } from "../lib/route.ts";
import { cathedralSide, glareSide, sun } from "../lib/seat.ts";

const NOW = Date.parse("2026-12-22T07:00:00Z");
const at = (min: number) => new Date(NOW + min * 60_000).toISOString();

const train = (id: string, leaves: number, arrives: number, late = 0, over: Partial<Train> = {}): Train => ({
  id, headcode: null, operatorCode: "TP", operatorName: "TransPennine Express", terminus: "Leeds",
  departure: { planned: at(leaves), live: at(leaves + late), happened: false },
  arrival: { planned: at(arrives), live: at(arrives + late), happened: false },
  platform: null, cancelled: false, arrivalCancelled: false, reason: null, atPlatform: false,
  carriages: null, ...over,
});

test("direction follows the time of day, in UK time", () => {
  const route = readRoute(null);
  assert.equal(isHomeward(route, null, Date.parse("2026-12-22T11:59:00Z")), false);
  assert.equal(isHomeward(route, null, Date.parse("2026-12-22T12:00:00Z")), true);
  assert.equal(isHomeward(route, null, Date.parse("2026-07-01T11:00:00Z")), true); // noon BST
});

test("a manual swap lasts until the next half day, or for good without auto", () => {
  const morning = Date.parse("2026-12-22T08:00:00Z");
  const evening = Date.parse("2026-12-22T17:00:00Z");
  const nextDay = Date.parse("2026-12-23T08:00:00Z");
  const auto = readRoute(null);
  const swap = swapDirection(auto, null, morning);
  assert.deepEqual([morning, evening, nextDay].map((t) => isHomeward(auto, swap, t)), [true, true, false]);
  const back = swapDirection(auto, null, evening);
  assert.equal(isHomeward(auto, back, evening), false);
  assert.equal(isHomeward(auto, back, nextDay), false);
  const manual = { ...auto, auto: false };
  const kept = swapDirection(manual, null, morning);
  assert.equal(isHomeward(manual, kept, nextDay), true);
});

test("keeps settings saved by the first version", () => {
  assert.deepEqual(readRoute({ from: "DHM", to: "LDS", operator: "" }), { home: "DHM", work: "LDS", operator: "", auto: true });
});

test("plan B is the first to arrive, whichever company", () => {
  const off = train("a", 5, 65, 0, { cancelled: true });
  const slow = train("b", 20, 95);
  const fast = train("c", 30, 85, 0, { operatorCode: "GR" });
  const found = planB([off, slow, fast], "TP", NOW)!;
  assert.deepEqual([found.problem.id, found.plan?.id], ["a", "c"]);
  assert.equal(planB([slow, fast], "TP", NOW), null);
  assert.equal(planB([off], "TP", NOW)!.plan, null);
});

test("plan B can be to wait for a late train", () => {
  const late = train("a", 5, 65, 12);
  assert.equal(planB([late, train("b", 40, 100)], "TP", NOW)!.plan, late);
});

test("last train skips cancelled ones and says which", () => {
  const trains = [train("a", 60, 120), train("b", 90, 150), train("c", 120, 180, 0, { cancelled: true })];
  const { last, cancelledAfter } = lastTrain(trains, "TP", NOW);
  assert.equal(last?.id, "b");
  assert.deepEqual(cancelledAfter.map((t) => t.id), ["c"]);
  assert.equal(lastTrain([], "TP", NOW).last, null);
});

const stop = (code: string, min: number, arrived = false, left = false, cancelled = false): Stop => ({
  code, name: code, platform: null, cancelled,
  arrival: { planned: at(min), live: at(min), happened: arrived },
  departure: { planned: at(min + 1), live: at(min + 1), happened: left },
});

test("journey stages from platform to arrival", () => {
  const stage = (stops: Stop[]) => progress(stops, "NCL", "YRK", NOW).stage;
  const rest = [stop("DHM", 10), stop("YRK", 40), stop("LDS", 70)];
  assert.equal(stage([stop("NCL", -5, true), ...rest]), "waiting");
  const going = progress([stop("NCL", -5, true, true), ...rest], "NCL", "YRK", NOW);
  assert.deepEqual([going.stage, going.next?.code, going.stopsBefore], ["travelling", "DHM", 1]);
  assert.equal(stage([stop("NCL", -50, true, true), stop("DHM", -30, true, true), stop("YRK", 5)]), "get-ready");
  assert.equal(stage([stop("NCL", -50, true, true), stop("YRK", 0, true)]), "arrived");
  assert.equal(stage([stop("NCL", -5, true, true), stop("YRK", 40, false, false, true)]), "cancelled");
  assert.equal(stage([stop("NCL", 0)]), "unknown");
});

const rtt = (over: object, first: object, last: object): RttService => ({
  scheduleMetadata: { identity: "P1", departureDate: "2026-12-22" },
  locations: [
    { location: { description: "Newcastle" }, temporalData: { departure: first }, ...over },
    { location: { description: "York" }, temporalData: { arrival: last } },
  ],
});

test("works out the knock-on from a late incoming train", () => {
  const own = rtt(
    { associatedServices: [{ associationData: { associationType: "FORM_FROM" }, scheduleMetadata: { identity: "P0", departureDate: "2026-12-22" } }] },
    { scheduleAdvertised: at(20) }, {},
  );
  assert.equal(incomingId(own), "P0:2026-12-22");
  const before = (planned: number, live: number) =>
    rtt({}, {}, { scheduleAdvertised: at(planned), realtimeForecast: at(live) });
  assert.equal(toIncoming(own, before(5, 25))?.knockOn, 10); // 5 late on arrival, 5 to turn round
  assert.equal(toIncoming(own, before(5, 12))?.knockOn, 0);
  assert.equal(toIncoming(own, before(18, 18))?.knockOn, 0); // the timetable allows only 2
  const left = rtt({}, { scheduleAdvertised: at(-5), realtimeActual: at(-5) }, {});
  assert.equal(toIncoming(left, before(5, 25)), null);
  assert.equal(incomingId(left), null);
});

test("learns the usual platform and length per train", () => {
  const day = (platform: string | null, carriages: number | null): DayTrain[] => [{
    time: "07:00", operatorCode: "TP", operatorName: "", platform, carriages, cancelled: false, arrivedLate: 0,
  }];
  const usual = summarise([day("3", 5), day("3", 10), day("4", 10), day(null, null)]);
  assert.deepEqual(usual, { days: 4, trains: { "07:00 TP": { runs: 3, platform: "3", platformRuns: 2, carriages: 10 } } });
});

const trip = (daysAgo: number, over: Partial<Journey> = {}): Journey => ({
  id: `P${daysAgo}:x`, from: "NCL", to: "YRK", operatorCode: "TP", operatorName: "TransPennine Express",
  departs: at(-daysAgo * 1440), due: at(-daysAgo * 1440 + 60), outcome: "arrived", late: 0, claimed: false, ...over,
});

test("claims follow each company's limit", () => {
  assert.equal(canClaim(trip(1, { late: 15 })), true);
  assert.equal(canClaim(trip(1, { late: 14 })), false);
  assert.equal(canClaim(trip(1, { late: 29, operatorCode: "GR" })), false);
  assert.equal(canClaim(trip(1, { outcome: "cancelled", late: null })), true);
  assert.equal(canClaim(trip(1, { outcome: "pending", late: null })), false);
});

test("a trip settles from the recorded arrival, and gives up after a day", () => {
  const pending = trip(0, { outcome: "pending", late: null });
  const detail = (s: Stop) => ({ id: "", fetchedAt: "", stale: false, operatorName: "", headcode: null, reason: null, stops: [s] });
  const late = stop("YRK", 60, true);
  late.arrival!.live = at(80);
  assert.equal(settle(pending, detail(late), NOW).late, 20);
  assert.equal(settle(pending, detail(stop("YRK", 60, false, false, true)), NOW).outcome, "cancelled");
  assert.equal(settle(pending, detail(stop("YRK", 60)), NOW).outcome, "pending");
  assert.equal(settle(pending, null, NOW + 2 * 86_400_000).outcome, "unknown");
});

test("streaks stop at the first late train and badges count a week", () => {
  const trips = [trip(1), trip(2, { late: 4 }), trip(3, { late: 9 }), trip(4)];
  assert.equal(stats(trips).streak, 2);
  assert.equal(stats(trips).minutesLost, 13);
  assert.match(stats([1, 2, 3, 4, 5].map((d) => trip(d))).badges.join(), /5 on time in a row/);
  const bad = (days: number[]) => stats(days.map((d) => trip(d, { outcome: "cancelled", late: null }))).badges.join();
  assert.match(bad([1, 3, 6]), /3 cancellations/);
  assert.doesNotMatch(bad([1, 9, 17]), /cancellations/);
});

test("sun and views are on the correct side", () => {
  const noon = sun(Date.parse("2026-06-21T12:06:00Z"), 54.97, -1.62);
  assert.ok(Math.abs(noon.altitude - 58.5) < 1 && Math.abs(noon.azimuth - 180) < 3, JSON.stringify(noon));
  const morning = Date.parse("2026-03-20T07:30:00Z"); // sun in the east
  assert.equal(glareSide("NCL", "YRK", morning), "left");
  assert.equal(glareSide("YRK", "NCL", morning), "right");
  assert.equal(glareSide("NCL", "YRK", Date.parse("2026-12-22T23:00:00Z")), null);
  assert.equal(cathedralSide("NCL", "YRK"), "left");
  assert.equal(cathedralSide("YRK", "NCL"), "right");
  assert.equal(cathedralSide("YRK", "LDS"), null);
});

test("calendar helpers cross months and know weekends", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.deepEqual(["2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28"].map(isWeekday), [true, false, false, true]);
});
