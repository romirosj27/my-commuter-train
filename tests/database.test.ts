import assert from "node:assert/strict";
import { test } from "node:test";
import { explain } from "../lib/mongo/database.ts";

test("explains database problems without repeating the driver's message", () => {
  const error = (name: string, message: string, code?: unknown) => Object.assign(new Error(message), { name, code });
  assert.match(explain(error("MongoServerError", "bad auth : authentication failed", 8000)), /password/);
  assert.match(explain(error("Error", "querySrv ENOTFOUND _mongodb._tcp.x.mongodb.net", "ENOTFOUND")), /can't be found/);
  assert.match(explain(error("MongoParseError", "Invalid scheme, expected connection string to start with")), /valid/);
  assert.match(explain(error("MongoRuntimeError", "Unable to parse ss> with URL")), /symbols/);
  assert.match(explain(error("MongoServerSelectionError", "tlsv1 alert internal error")), /isn't answering/);
  assert.ok(!explain(error("Odd", "mongodb://me:secret@x")).includes("secret"));
});
