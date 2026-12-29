// Stand-in for data.rtt.io, shaped like RTT's published spec, with made-up trains.
// For development without a token:
//   npm run mock
//   RTT_BASE_URL=http://localhost:4010 RTT_TOKEN=mock-refresh npm run dev
// MOCK_HOUR=100 sets the hourly allowance. MOCK_NARROW=1 refuses custom time windows, as a restricted token may, and detailed mode.
import http from "node:http";

const STOPS = [["NCL", "Newcastle", 0], ["DHM", "Durham", 12], ["DAR", "Darlington", 29], ["NTR", "Northallerton", 41], ["YRK", "York", 62], ["LDS", "Leeds", 88], ["MCV", "Manchester Victoria", 145], ["LIV", "Liverpool Lime Street", 185]];
const minute = 60_000;
const start = Math.floor(Date.now() / minute) * minute;
const TRAINS = [
  { id: "P09999", op: ["TP", "TransPennine Express"], head: "9M05", leaves: -110, late: 24, plat: ["3", "3"] },
  { id: "P10001", op: ["TP", "TransPennine Express"], head: "9M07", leaves: -20, late: 0, plat: ["3", "3"] },
  { id: "P10002", op: ["TP", "TransPennine Express"], head: "9M09", leaves: 8, late: 4, plat: ["3", "4"], reason: ["DELAY", "Late incoming train", "This train is delayed by the late arrival of an earlier train"] },
  { id: "G20001", op: ["GR", "LNER"], head: "1E15", leaves: 21, late: 0, plat: ["2", "2"] },
  { id: "P10003", op: ["TP", "TransPennine Express"], head: "9M11", leaves: 38, late: 0, plat: ["3", null], cancelled: true, reason: ["CANCEL", "Train crew", "This train is cancelled because of a shortage of train crew"] },
  { id: "P10004", op: ["TP", "TransPennine Express"], head: "9M13", leaves: 68, late: 0, plat: ["3", null], cars: 5, from: { id: "P00004", late: 22, turnround: 9 } },
  { id: "P10005", op: ["TP", "TransPennine Express"], head: "9M15", leaves: 98, late: 11, plat: ["4", null], from: { id: "P00005", late: 14, turnround: 9 } },
];
// Trains whose last trip feeds one above. They end at Newcastle.
const FEEDERS = TRAINS.filter((t) => t.from).map((t) => ({ ...t, ...t.from }));
const iso = (t) => new Date(t).toISOString();

function time(t, offset) {
  const planned = start + (t.leaves + offset) * minute;
  const live = planned + t.late * minute;
  return {
    scheduleAdvertised: iso(planned),
    isCancelled: Boolean(t.cancelled),
    ...(t.cancelled ? {} : live <= Date.now() ? { realtimeActual: iso(live) } : { realtimeForecast: iso(live) }),
  };
}
function call(t, i) {
  const [code, name, offset] = STOPS[i];
  return {
    location: { namespace: "gb-nr", description: name, shortCodes: [code], longCodes: [] },
    temporalData: {
      ...(i ? { arrival: time(t, offset - 1) } : {}),
      ...(i < STOPS.length - 1 ? { departure: time(t, offset) } : {}),
      scheduledCallType: "ADVERTISED_OPEN",
      realtimeCallType: t.cancelled ? null : "ADVERTISED_OPEN",
      displayAs: t.cancelled ? "CANCELLED" : "CALL",
      status: null,
    },
    locationMetadata: { platform: { planned: t.plat[0], actual: i ? null : t.plat[1] }, numberOfVehicles: t.cars ?? 10 },
  };
}
const meta = (t, date = iso(start).slice(0, 10)) => ({
  uniqueIdentity: `gb-nr:${t.id}:${date}`, namespace: "gb-nr", identity: t.id, departureDate: date, operator: { code: t.op[0], name: t.op[1] },
  modeType: "TRAIN", inPassengerService: true, trainReportingIdentity: t.head,
});
/** Any other day: the same trains, all run on time (but for one on Tuesdays) from platform 3 with 10 carriages. */
function otherDay(t, i, days) {
  const usual = { ...t, late: 0, cancelled: false, cars: 10, plat: ["3", days < 0 ? "3" : null] };
  const shifted = JSON.parse(JSON.stringify(call(usual, i)), (key, value) =>
    typeof value === "string" && /^\d{4}-.*Z$/.test(value) ? iso(Date.parse(value) + days * 1440 * minute) : value);
  for (const time of [shifted.temporalData.arrival, shifted.temporalData.departure]) {
    if (!time) continue;
    delete time.realtimeForecast;
    delete time.realtimeActual;
    // Tuesdays are bad for one train, so days can be compared.
    const bad = t.id === "P10002" && new Date(time.scheduleAdvertised).getUTCDay() === 2;
    if (days < 0) time.realtimeActual = iso(Date.parse(time.scheduleAdvertised) + (bad ? 14 : 0) * minute);
  }
  return shifted;
}
const reasons = (t) => t.reason ? [{ type: t.reason[0], shortText: t.reason[1], longText: t.reason[2] }] : [];

const hourly = Number(process.env.MOCK_HOUR ?? 100000);
let used = [];

http.createServer((req, res) => {
  const url = new URL(req.url, "http://mock");
  const q = url.searchParams;
  const reply = (status, body) => {
    console.log(status, req.url);
    res.writeHead(status, { "Content-Type": "application/json", "X-RateLimit-Limit-Hour": hourly,
      "X-RateLimit-Remaining-Hour": Math.max(0, hourly - used.length), "Retry-After": 1800 });
    res.end(body && JSON.stringify(body));
  };
  used = used.filter((t) => t > Date.now() - 60 * minute);
  if (used.length >= hourly) return reply(429, { error: "Rate limit" });
  used.push(Date.now());
  const auth = req.headers.authorization;
  if (url.pathname === "/api/get_access_token") {
    return auth === "Bearer mock-refresh"
      ? reply(200, { token: "mock-access", entitlements: [], validUntil: iso(Date.now() + 20 * minute) })
      : reply(401, { error: "Invalid token" });
  }
  if (auth !== "Bearer mock-access" && auth !== "Bearer mock-longlife") return reply(401, { error: "Invalid token" });

  if (url.pathname === "/api/info") {
    const entitlements = process.env.MOCK_NARROW ? [] : ["allowDetailed", "allowAllocationsPassenger"];
    return reply(200, { api_version: "2026-04-09", credentials: { entitlements, historyRestriction: true, historyRestrictToDays: 14 } });
  }
  if (url.pathname === "/gb-nr/location") {
    if (process.env.MOCK_NARROW && q.has("timeWindow")) return reply(403, { error: "Not entitled" });
    const at = STOPS.findIndex((s) => s[0] === q.get("code"));
    const to = q.has("filterTo") ? STOPS.findIndex((s) => s[0] === q.get("filterTo")) : Infinity;
    const from = q.has("filterFrom") ? STOPS.findIndex((s) => s[0] === q.get("filterFrom")) : -1;
    // Stations off this line: a made-up delay each, plus an empty train and a bus that are later still.
    if (at < 0) {
      const code = q.get("code");
      const late = (code.charCodeAt(0) * 7 + code.charCodeAt(1) * 13 + code.charCodeAt(2)) % 97;
      const one = (id, head, minutes, over) => ({
        scheduleMetadata: { ...meta({ id, op: ["XC", "CrossCountry"], head }), ...over },
        temporalData: { arrival: { scheduleAdvertised: iso(start - 150 * minute), realtimeActual: iso(start + (minutes - 150) * minute) }, scheduledCallType: "ADVERTISED_OPEN", displayAs: "CALL" },
        origin: [{ location: { description: "Penzance" } }], destination: [{ location: { description: "Aberdeen" } }],
        reasons: late % 2 ? [{ type: "DELAY", shortText: "Signals", longText: "This train is delayed by a fault with the signalling system" }] : [],
      });
      // A full day too: every 12 minutes since the time asked from, worse at some stations and hours.
      const from = Date.parse(q.get("timeFrom"));
      const day = Array.from({ length: Math.floor((start - from) / (12 * minute)) }, (_, i) => {
        const hour = Math.floor(i / 5);
        const trouble = (code.charCodeAt(1) + hour * 3) % 10;
        const by = (i * 7) % 10 < trouble - 3 ? 5 + ((i * 5) % 30) : i % 4;
        const planned = from + i * 12 * minute;
        return {
          scheduleMetadata: meta({ id: `D${code}${i}`, op: ["NT", "Northern"], head: "2N01" }),
          temporalData: { departure: { scheduleAdvertised: iso(planned), realtimeActual: iso(planned + by * minute) }, scheduledCallType: "ADVERTISED_OPEN", displayAs: trouble === 9 && i % 5 === 0 ? "CANCELLED" : "CALL" },
          origin: [{ location: { description: "Hull" } }], destination: [{ location: { description: "Chester" } }],
          reasons: by >= 5 ? [{ type: "DELAY", longText: "This train is delayed by a shortage of train crew" }] : [],
        };
      });
      return reply(200, { services: [...day, one(`X${code}`, "1S51", late, {}), one(`E${code}`, "5S51", 140, { inPassengerService: false }), one(`B${code}`, "0B51", 145, { modeType: "REPLACEMENT_BUS" })] });
    }
    if (at < 0 || to <= at || from >= at) return reply(204);
    const begin = q.has("timeFrom") ? Date.parse(q.get("timeFrom")) : Date.now();
    const end = begin + Number(q.get("timeWindow") ?? 60) * minute;
    const days = Math.round((Date.parse(iso(begin + 60 * minute).slice(0, 10)) - Date.parse(iso(start).slice(0, 10))) / (1440 * minute));
    if (days !== 0) {
      const date = iso(begin + 60 * minute).slice(0, 10);
      // Tomorrow the 09:xx-style usual train P10002 is missing, so the evening check has news.
      const running = TRAINS.filter((t) => days < 0 || t.id !== "P10002");
      return reply(200, { services: running.map((t) => ({ ...otherDay(t, at, days), scheduleMetadata: meta(t, date), reasons: [],
        destination: [{ location: { description: STOPS.at(-1)[1] } }] })) });
    }
    const services = TRAINS
      .filter((t) => { const due = start + (t.leaves + STOPS[at][2]) * minute; return due >= begin && due <= end; })
      .map((t) => ({ ...call(t, at), scheduleMetadata: meta(t), reasons: reasons(t),
        destination: [{ location: { description: STOPS.at(-1)[1] } }] }));
    return services.length ? reply(200, { services }) : reply(204);
  }
  if (url.pathname === "/gb-nr/service") {
    if (process.env.MOCK_NARROW && q.has("detailed")) return reply(403, { error: "Not entitled" });
    const feeder = FEEDERS.find((x) => x.id === q.get("identity"));
    if (feeder) {
      const planned = start + (feeder.leaves - feeder.turnround) * minute;
      return reply(200, { service: { scheduleMetadata: meta(feeder), locations: [
        { location: { description: "Liverpool Lime Street", shortCodes: ["LIV"] }, temporalData: { departure: { scheduleAdvertised: iso(planned - 185 * minute), realtimeActual: iso(planned - 175 * minute) }, scheduledCallType: "ADVERTISED_OPEN", displayAs: "CALL" } },
        { location: { description: "Newcastle", shortCodes: ["NCL"] }, temporalData: { arrival: { scheduleAdvertised: iso(planned), realtimeForecast: iso(planned + feeder.late * minute) }, scheduledCallType: "ADVERTISED_OPEN", displayAs: "CALL" } },
      ] } });
    }
    const t = TRAINS.find((x) => x.id === q.get("identity"));
    return t
      ? reply(200, { service: { scheduleMetadata: meta(t), reasons: reasons(t), locations: STOPS.map((_, i) => ({ ...call(t, i),
          ...(i === 0 && t.from && q.has("detailed") && { associatedServices: [{ associationData: { associationType: "FORM_FROM", isPublic: false }, scheduleMetadata: meta(FEEDERS.find((f) => f.id === t.from.id)) }] }) })) } })
      : reply(404, { error: "Not found" });
  }
  reply(404, { error: "Not found" });
}).listen(Number(process.env.PORT ?? 4010), () => console.log("Mock RTT on http://localhost:4010"));
