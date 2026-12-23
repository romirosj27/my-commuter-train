import assert from "node:assert/strict";
import { test } from "node:test";
import { perTrip, perYear, readTicket } from "../lib/cost.ts";
import { dayScores, delayOdds, rankDays, verdict } from "../lib/history/odds.ts";
import { type PastDay, summarise } from "../lib/history/usual.ts";
import { canClaim, type Journey, settle, stats } from "../lib/journeys.ts";
import { addDays, isWeekday } from "../lib/live/clock.ts";
import { tellStory, traceStep } from "../lib/live/detective.ts";
import { whenToLeave } from "../lib/live/leave.ts";
import { weighUp } from "../lib/live/options.ts";
import { firstInTrouble, lastTrain } from "../lib/live/planb.ts";
import { progress } from "../lib/live/progress.ts";
import { type DayTrain, incomingId, type RttService, toIncoming } from "../lib/live/rtt.ts";
import type { Stop, Train, Usual } from "../lib/live/types.ts";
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
  assert.deepEqual(readRoute({ from: "DHM", to: "LDS", operator: "" }), { home: "DHM", work: "LDS", operator: "", auto: true, walkHome: 0, walkWork: 0 });
});

test("only the user's first train counts as trouble", () => {
  const off = train("a", 5, 65, 0, { cancelled: true });
  const late = train("b", 5, 65, 10);
  const fine = train("c", 30, 85, 0, { operatorCode: "GR" });
  assert.equal(firstInTrouble([off, fine], "TP", NOW), off);
  assert.equal(firstInTrouble([late, fine], "", NOW), late);
  assert.equal(firstInTrouble([fine, train("d", 40, 90, 20)], "", NOW), null);
  assert.equal(firstInTrouble([off, fine], "GR", NOW), null);
  assert.deepEqual(weighUp(off, [off], NOW), []);
  assert.equal(weighUp(late, [late, train("e", 40, 100)], NOW)[0].train, late); // Waiting can win.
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

const past = (date: string, over: Partial<DayTrain> = {}): PastDay => ({
  date,
  trains: [{ time: "07:00", operatorCode: "TP", operatorName: "", platform: "3", carriages: 10, cancelled: false, arrivedLate: 0, ...over }],
});

test("learns each train's usual platform, length and record", () => {
  const usual = summarise([
    past("2026-12-15", { arrivedLate: 10 }), // Tuesday
    past("2026-12-16", { carriages: 5 }),
    past("2026-12-17", { platform: "4", arrivedLate: 9 }),
    past("2026-12-18", { platform: null, carriages: null, cancelled: true, arrivedLate: null }),
    past("2026-12-21", { arrivedLate: null }), // Never recorded, so no evidence either way.
  ]);
  assert.deepEqual(usual["07:00 TP"], {
    runs: 4, platform: "3", platformRuns: 3, carriages: 10,
    reliability: { 2: { runs: 1, bad: 1 }, 3: { runs: 1, bad: 0 }, 4: { runs: 1, bad: 0 }, 5: { runs: 1, bad: 1 } },
  });
});

const usualWith = (reliability: Usual["reliability"]): Usual =>
  ({ runs: 9, platform: "3", platformRuns: 9, carriages: 10, reliability });
const lateInbound = { from: "Leeds", at: "Newcastle", late: 20, arrives: at(20), knockOn: 8 };

test("delay odds use the same weekday once there are enough, and today's incoming train", () => {
  const t = train("a", 30, 90);
  const few = usualWith({ 1: { runs: 3, bad: 0 }, 2: { runs: 3, bad: 3 } });
  assert.deepEqual(delayOdds(t, few, null, 2), { level: "risky", text: "10+ min late or cancelled on 3 of the last 6 weekdays." });
  const many = usualWith({ 1: { runs: 9, bad: 9 }, 2: { runs: 9, bad: 0 } });
  assert.deepEqual(delayOdds(t, many, null, 2), { level: "good", text: "No bad delays on the last 9 Tuesdays." });
  assert.equal(delayOdds(t, many, lateInbound, 2)?.level, "risky");
  assert.equal(delayOdds(t, usualWith({ 2: { runs: 3, bad: 3 } }), null, 2), null);
  assert.equal(delayOdds(t, undefined, null, 2), null);
  assert.equal(delayOdds(train("a", 30, 90, 6), many, null, 2), null);
});

test("ranks weekdays from mornings out and afternoons back, for the chosen company", () => {
  const each = (bad: number) => usualWith({ 1: { runs: 4, bad }, 2: { runs: 4, bad: 0 }, 3: { runs: 4, bad: 1 }, 4: { runs: 4, bad: 1 }, 5: { runs: 4, bad: 1 } });
  const out = { days: 20, filling: false, trains: { "07:00 TP": each(4), "07:10 GR": each(0), "17:00 TP": each(0) } };
  const back = { days: 20, filling: false, trains: { "17:05 TP": each(4), "08:00 TP": each(0) } };
  const scores = dayScores(out, back, "TP");
  assert.deepEqual(scores[0], { weekday: 1, name: "Monday", runs: 8, bad: 8 });
  assert.deepEqual([rankDays(scores)![0].name, rankDays(scores)![4].name], ["Tuesday", "Monday"]);
  assert.equal(verdict(rankDays(scores)!), "Tuesday has been the most reliable, Monday the least.");
  const even = [1, 2, 3].map((weekday) => ({ weekday, name: `D${weekday}`, runs: 10, bad: 1 }));
  assert.equal(verdict(even), "No single day stands out.");
  assert.match(verdict([...even, { ...even[0], name: "Tuesday", bad: 5 }]), /^Avoid Tuesday/);
  assert.equal(rankDays(dayScores(out, { ...back, trains: {} }, "TP")), null);
});

test("says when to set off, and how fast once that has passed", () => {
  const pace = (leaves: number, late = 0) => whenToLeave(train("a", leaves, 99, late), 10, NOW)?.pace;
  const early = whenToLeave(train("a", 30, 99, 5), 10, NOW)!;
  assert.deepEqual([early.pace, early.by, early.extra], ["wait", at(23), 5]);
  assert.equal(pace(12), "go");
  assert.equal(pace(9), "brisk");
  assert.equal(pace(6), "run");
  assert.equal(pace(5), "missed");
  assert.equal(pace(5, 10), "wait");
  assert.equal(whenToLeave(train("a", 30, 99), 0, NOW), null);
  assert.equal(whenToLeave(train("a", 200, 260), 10, NOW), null);
});

test("weighs up waiting, the same company and the quickest", () => {
  const problem = train("late", 0, 60, 40);
  const other = train("lner", 10, 70, 0, { operatorCode: "GR", operatorName: "LNER" });
  const next = train("next", 30, 90);
  const options = weighUp(problem, [problem, other, next], NOW);
  assert.deepEqual(options.map((o) => [o.train.id, o.behind, o.claim, o.otherCompany, o.quickest]), [
    ["lner", 10, false, true, true], ["next", 30, true, false, false], ["late", 40, true, false, false],
  ]);
  const gone = train("x", 0, 60, 0, { cancelled: true });
  assert.deepEqual(weighUp(gone, [gone, next], NOW).map((o) => o.train.id), ["next"]);
});

test("traces a delay to where the time was lost", () => {
  const call = (name: string, planned: number, late: number, happened = true) => ({
    ...stop(name, planned, happened), name,
    arrival: { planned: at(planned), live: at(planned + late), happened },
    departure: { planned: at(planned), live: at(planned + late), happened },
  });
  const late = { reason: null, stops: [call("Leeds", -60, 12), call("York", -30, 13)] };
  assert.equal(traceStep(late, true)?.inherited, 12);
  assert.deepEqual(traceStep(late, false)?.lost, { minutes: 12, where: "before leaving Leeds" });
  const onWay = { reason: "Signal fault", stops: [call("Hull", -90, 0), call("Leeds", -60, 1), call("York", -30, 12), call("Durham", 30, 40, false)] };
  const found = traceStep(onWay, true)!;
  assert.deepEqual(found.lost, { minutes: 11, where: "between Leeds and York" });
  assert.deepEqual(tellStory([traceStep(late, true)!, found]), [
    "Your train starts at Leeds, 12 min late, because the train that forms it was late.",
    "The 05:30 from Hull lost 11 min between Leeds and York.",
    "Signal fault",
  ]);
  assert.deepEqual(tellStory([traceStep({ reason: null, stops: [call("Hull", -9, 1)] }, true)!]), []);
});

test("works out the cost of a trip and a year", () => {
  assert.equal(perTrip({ kind: "day", price: 20, daysPerWeek: 3 }), 10);
  assert.equal(perTrip({ kind: "flexi", price: 160, daysPerWeek: 2 }), 10);
  assert.equal(perTrip({ kind: "week", price: 100, daysPerWeek: 5 }), 10);
  assert.equal(perYear({ kind: "week", price: 100, daysPerWeek: 5 }), 4600);
  assert.equal(perYear({ kind: "year", price: 5000, daysPerWeek: 2 }), 5000);
  assert.equal(readTicket({ kind: "day", price: 0, daysPerWeek: 5 }), null);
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
