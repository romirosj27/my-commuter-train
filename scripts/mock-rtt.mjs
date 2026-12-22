// Stand-in for data.rtt.io, shaped like RTT's published spec, with made-up trains.
// For development without a token:
//   npm run mock
//   RTT_BASE_URL=http://localhost:4010 RTT_TOKEN=mock-refresh npm run dev
// MOCK_NARROW=1 refuses custom time windows, as a restricted token may.
import http from "node:http";

const STOPS = [["NCL", "Newcastle", 0], ["DHM", "Durham", 12], ["DAR", "Darlington", 29], ["NTR", "Northallerton", 41], ["YRK", "York", 62], ["LDS", "Leeds", 88], ["MCV", "Manchester Victoria", 145], ["LIV", "Liverpool Lime Street", 185]];
const minute = 60_000;
const start = Math.floor(Date.now() / minute) * minute;
const TRAINS = [
  { id: "P10001", op: ["TP", "TransPennine Express"], head: "9M07", leaves: -20, late: 0, plat: ["3", "3"] },
  { id: "P10002", op: ["TP", "TransPennine Express"], head: "9M09", leaves: 8, late: 4, plat: ["3", "4"], reason: ["DELAY", "Late incoming train", "This train is delayed by the late arrival of an earlier train"] },
  { id: "G20001", op: ["GR", "LNER"], head: "1E15", leaves: 21, late: 0, plat: ["2", "2"] },
  { id: "P10003", op: ["TP", "TransPennine Express"], head: "9M11", leaves: 38, late: 0, plat: ["3", null], cancelled: true, reason: ["CANCEL", "Train crew", "This train is cancelled because of a shortage of train crew"] },
  { id: "P10004", op: ["TP", "TransPennine Express"], head: "9M13", leaves: 68, late: 0, plat: ["3", null] },
  { id: "P10005", op: ["TP", "TransPennine Express"], head: "9M15", leaves: 98, late: 11, plat: ["4", null] },
];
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
    locationMetadata: { platform: { planned: t.plat[0], actual: i ? null : t.plat[1] } },
  };
}
const meta = (t) => ({
  uniqueIdentity: `gb-nr:${t.id}:${iso(start).slice(0, 10)}`, namespace: "gb-nr", identity: t.id,
  departureDate: iso(start).slice(0, 10), operator: { code: t.op[0], name: t.op[1] },
  modeType: "TRAIN", inPassengerService: true, trainReportingIdentity: t.head,
});
const reasons = (t) => t.reason ? [{ type: t.reason[0], shortText: t.reason[1], longText: t.reason[2] }] : [];

http.createServer((req, res) => {
  const url = new URL(req.url, "http://mock");
  const q = url.searchParams;
  const reply = (status, body) => {
    console.log(status, req.url);
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(body && JSON.stringify(body));
  };
  const auth = req.headers.authorization;
  if (url.pathname === "/api/get_access_token") {
    return auth === "Bearer mock-refresh"
      ? reply(200, { token: "mock-access", entitlements: [], validUntil: iso(Date.now() + 20 * minute) })
      : reply(401, { error: "Invalid token" });
  }
  if (auth !== "Bearer mock-access" && auth !== "Bearer mock-longlife") return reply(401, { error: "Invalid token" });

  if (url.pathname === "/gb-nr/location") {
    if (process.env.MOCK_NARROW && q.has("timeWindow")) return reply(403, { error: "Not entitled" });
    const at = STOPS.findIndex((s) => s[0] === q.get("code"));
    const to = q.has("filterTo") ? STOPS.findIndex((s) => s[0] === q.get("filterTo")) : Infinity;
    const from = q.has("filterFrom") ? STOPS.findIndex((s) => s[0] === q.get("filterFrom")) : -1;
    if (at < 0 || to <= at || from >= at) return reply(204);
    const begin = q.has("timeFrom") ? Date.parse(q.get("timeFrom")) : Date.now();
    const end = begin + Number(q.get("timeWindow") ?? 60) * minute;
    const services = TRAINS
      .filter((t) => { const due = start + (t.leaves + STOPS[at][2]) * minute; return due >= begin && due <= end; })
      .map((t) => ({ ...call(t, at), scheduleMetadata: meta(t), reasons: reasons(t),
        destination: [{ location: { description: STOPS.at(-1)[1] } }] }));
    return services.length ? reply(200, { services }) : reply(204);
  }
  if (url.pathname === "/gb-nr/service") {
    const t = TRAINS.find((x) => x.id === q.get("identity"));
    return t
      ? reply(200, { service: { scheduleMetadata: meta(t), reasons: reasons(t), locations: STOPS.map((_, i) => call(t, i)) } })
      : reply(404, { error: "Not found" });
  }
  reply(404, { error: "Not found" });
}).listen(Number(process.env.PORT ?? 4010), () => console.log("Mock RTT on http://localhost:4010"));
