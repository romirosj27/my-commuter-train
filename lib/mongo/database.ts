import { type Db, MongoClient } from "mongodb";
import { LiveError } from "../live/rtt.ts";

let connecting: Promise<MongoClient> | null = null;

/** Says what to fix. Never includes the address or the driver's own message, which can hold the password. */
export function explain(error: unknown): string {
  const { name = "", message = "", code } = (error ?? {}) as { name?: string; message?: string; code?: unknown };
  if (code === 18 || code === 8000 || /auth/i.test(message)) {
    return "The database rejected the username or password in MONGODB_URI.";
  }
  if (/ENOTFOUND|ENODATA|querySrv/i.test(`${code} ${message}`)) {
    return "The database address in MONGODB_URI can't be found. The database may be paused or deleted.";
  }
  if (/unescaped|malformed|unable to parse/i.test(message)) {
    return "MONGODB_URI can't be read. A password with symbols such as @ or # often causes this.";
  }
  if (/MongoParseError|URIError|InvalidArgument/.test(name) || /URI|connection string/i.test(message)) {
    return "MONGODB_URI isn't a valid database address.";
  }
  if (/ServerSelection|Network|Timeout/i.test(name)) {
    return "The database isn't answering. It may be paused, or not allow connections from this app.";
  }
  return "The database had a problem.";
}

/** Connects on first use, and tries again next time if that fails. */
export async function database(): Promise<Db> {
  try {
    connecting ??= new MongoClient(process.env.MONGODB_URI ?? "", {
      serverSelectionTimeoutMS: 8_000,
    }).connect();
    return (await connecting).db("data");
  } catch (error) {
    connecting = null;
    const { name, code } = error as { name?: string; code?: unknown };
    console.error("Couldn't connect to MongoDB:", name, code ?? "");
    throw new LiveError("database", explain(error));
  }
}
