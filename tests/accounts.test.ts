import assert from "node:assert/strict";
import { test } from "node:test";
import { daysText, readPlan, trainsOn } from "../lib/alerts/plan.ts";
import { isOwnerEmail, looksLikeEmail, sameMailbox } from "../lib/accounts/emails.ts";
import { hasSecret } from "../lib/alerts/secret.ts";
import { mergeTrips, readBackup } from "../lib/backup.ts";
import type { Journey } from "../lib/journeys.ts";

const watch = { from: "NCL", to: "YRK", time: "07:00", days: [1, 2, 3, 4, 5] };

test("checks and tidies the chosen trains", () => {
  const plan = readPlan({ trains: [{ ...watch, time: "17:05", days: [5, 1, 6] }, watch, { ...watch, days: [2] }], backOn: "soon" });
  assert.deepEqual(plan, { trains: [watch, { ...watch, time: "17:05", days: [1, 5] }], backOn: null });
  for (const bad of [{ ...watch, to: "NCL" }, { ...watch, from: "XXX" }, { ...watch, time: "7:00" }, { ...watch, days: [0, 6] }]) {
    assert.throws(() => readPlan({ trains: [bad] }));
  }
  assert.throws(() => readPlan(null));
  assert.throws(() => readPlan({ trains: [0, 1, 2, 3, 4, 5, 6].map((n) => ({ ...watch, time: `0${n}:00` })) }), /up to 6/);
  assert.equal(daysText([1, 2, 3, 4, 5]), "Monday to Friday");
  assert.equal(daysText([1, 3]), "Mon, Wed");
});

test("watches only the chosen days, and nothing until the first day back", () => {
  const plan = { trains: [watch, { ...watch, time: "08:00", days: [1] }], backOn: "2027-01-05" };
  assert.equal(trainsOn(plan, "2027-01-04").length, 0); // Monday, still away
  assert.deepEqual(trainsOn(plan, "2027-01-05").map((t) => t.time), ["07:00"]);
  assert.equal(trainsOn(plan, "2027-01-11").length, 2);
  assert.equal(trainsOn(plan, "2027-01-09").length, 0); // Saturday
});

test("only CRON_SECRET runs the checks", () => {
  const ask = (value: string) => new Request("https://x.test", { headers: { Authorization: `Bearer ${value}` } });
  process.env.CRON_SECRET = "one";
  assert.equal(hasSecret(ask("one")), true);
  assert.equal(hasSecret(ask("two")), false);
  delete process.env.CRON_SECRET;
  assert.equal(hasSecret(ask("undefined")), false);
});

test("recognises the same mailbox, and the owner", () => {
  assert.equal(sameMailbox(" Jo.Smith+trains@GoogleMail.com "), "josmith@gmail.com");
  assert.notEqual(sameMailbox("jo.smith@work.test"), sameMailbox("josmith@work.test"));
  for (const bad of ["", "jo", "jo@x", "a@b.test, c@d.test", "<a@b.test>", null, 5]) assert.equal(looksLikeEmail(bad), false);
  delete process.env.OWNER_EMAIL;
  for (const email of ["", "undefined", "@"]) assert.equal(isOwnerEmail(email), false);
  process.env.OWNER_EMAIL = "Jo.Smith@gmail.com";
  assert.equal(isOwnerEmail("josmith@gmail.com"), true);
  assert.equal(isOwnerEmail("josmith@gmail.com.evil.test"), false);
});

const trip = (id: string, over: Partial<Journey> = {}): Journey => ({
  id, from: "NCL", to: "YRK", operatorCode: "TP", operatorName: "TPE", departs: "2026-12-01T07:00:00Z",
  due: null, outcome: "pending", late: null, claimed: false, ...over,
});

test("combines trips from two phones", () => {
  const a = { journeys: [trip("a", { changed: 5, claimed: true }), trip("b"), trip("c")], deleted: { d: 9 } };
  const b = { journeys: [trip("a", { changed: 3 }), trip("b", { outcome: "arrived", late: 2 }), trip("d", { changed: 8 }), trip("e")], deleted: { c: 4 } };
  for (const both of [mergeTrips(a, b), mergeTrips(b, a)]) {
    const by = Object.fromEntries(both.journeys.map((j) => [j.id, j]));
    assert.deepEqual(Object.keys(by).sort(), ["a", "b", "e"]); // c and d were removed
    assert.equal(by.a.claimed, true);
    assert.equal(by.b.outcome, "arrived");
    assert.deepEqual(both.deleted, { d: 9, c: 4 });
  }
  // Added again after being removed.
  assert.equal(mergeTrips(a, { journeys: [trip("d", { changed: 10 })], deleted: {} }).journeys.length, 4);
});

test("a damaged or empty backup never breaks the app", () => {
  assert.deepEqual(readBackup(null), { journeys: [], deleted: {}, settings: {} });
  const odd = readBackup({ journeys: [null, {}, trip("a"), { id: "x", departs: "never" }], deleted: { a: "no" }, settings: { route: "{}", account: "k", "live:x": "y", "stand:NCL-YRK-TP": "front" } });
  assert.deepEqual([odd.journeys.length, odd.deleted, odd.settings], [1, {}, { route: "{}", "stand:NCL-YRK-TP": "front" }]);
});
