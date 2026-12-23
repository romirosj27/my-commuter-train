import assert from "node:assert/strict";
import { test } from "node:test";
import { toDetail, toInstant, toTrains, type RttLineUpService } from "../lib/live/rtt.ts";

const service = (over: Partial<RttLineUpService> = {}): RttLineUpService => ({
  scheduleMetadata: {
    identity: "P1", departureDate: "2026-07-01",
    operator: { code: "TP", name: "TransPennine Express" }, inPassengerService: true,
  },
  temporalData: {
    departure: { scheduleAdvertised: "2026-07-01T07:00:00Z", realtimeForecast: "2026-07-01T07:05:00Z" },
    scheduledCallType: "ADVERTISED_OPEN", displayAs: "CALL",
  },
  destination: [{ location: { description: "Liverpool Lime Street" } }],
  ...over,
});
const at = (arrival: object, displayAs = "CALL") =>
  service({ temporalData: { arrival, displayAs, scheduledCallType: "ADVERTISED_OPEN" } });

test("times without an offset are UK local time, summer and winter", () => {
  assert.equal(toInstant("2026-07-01T08:00:00"), "2026-07-01T07:00:00.000Z");
  assert.equal(toInstant("2026-12-01T08:00:00"), "2026-12-01T08:00:00.000Z");
  assert.equal(toInstant("2026-07-01T08:00:00+01:00"), "2026-07-01T07:00:00.000Z");
  assert.equal(toInstant(null), null);
});

test("joins the real arrival time on to each departure", () => {
  const [train] = toTrains([service()], [at({ scheduleAdvertised: "2026-07-01T08:02:00Z", realtimeForecast: "2026-07-01T08:09:00Z" })]);
  assert.equal(train.departure.live, "2026-07-01T07:05:00.000Z");
  assert.equal(train.arrival?.live, "2026-07-01T08:09:00.000Z");
  assert.equal(train.departure.happened, false);
});

test("an unmatched arrival is unknown, never guessed", () => {
  assert.equal(toTrains([service()], [])[0].arrival, null);
});

test("no live report leaves the live time empty rather than on time", () => {
  const s = service();
  s.temporalData!.departure = { scheduleAdvertised: "2026-07-01T07:00:00Z" };
  assert.equal(toTrains([s], [])[0].departure.live, null);
});

test("flags cancellations with the cancellation reason", () => {
  const s = service({ reasons: [{ type: "DELAY", shortText: "late" }, { type: "CANCEL", shortText: "crew", longText: null }] });
  s.temporalData!.displayAs = "CANCELLED";
  const [train] = toTrains([s], []);
  assert.equal(train.cancelled, true);
  assert.equal(train.reason, "crew");
});

test("flags a train that runs but skips the destination", () => {
  const [train] = toTrains([service()], [at({ isCancelled: true }, "CANCELLED")]);
  assert.equal(train.cancelled, false);
  assert.equal(train.arrivalCancelled, true);
});

test("reports platform changes only when planned and actual differ", () => {
  const platform = (planned: string | null, actual: string | null) =>
    toTrains([service({ locationMetadata: { platform: { planned, actual } } })], [])[0].platform;
  assert.deepEqual(platform("3", "4"), { name: "4", changed: true, confirmed: true });
  assert.deepEqual(platform("3", null), { name: "3", changed: false, confirmed: false });
  assert.equal(platform(null, null), null);
});

test("leaves out trains you can't board", () => {
  const setDown = service();
  setDown.temporalData!.scheduledCallType = "ADVERTISED_SET_DOWN";
  const empty = service();
  empty.scheduleMetadata.inPassengerService = false;
  assert.equal(toTrains([setDown, empty], []).length, 0);
});

test("detail keeps stops, including cancelled ones, and drops passing points", () => {
  const detail = toDetail({
    scheduleMetadata: service().scheduleMetadata,
    locations: [
      { location: { description: "Newcastle", shortCodes: ["NCL"] }, temporalData: { scheduledCallType: "ADVERTISED_OPEN", displayAs: "CALL" } },
      { location: { description: "Tyne Yard" }, temporalData: { scheduledCallType: null, displayAs: "PASS" } },
      { location: { description: "York", shortCodes: ["YRK"] }, temporalData: { scheduledCallType: "ADVERTISED_OPEN", realtimeCallType: null, displayAs: "CANCELLED" } },
    ],
  });
  assert.deepEqual(detail.stops.map((s) => [s.code, s.cancelled]), [["NCL", false], ["YRK", true]]);
});
