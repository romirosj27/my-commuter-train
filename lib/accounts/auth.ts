import { createHmac } from "node:crypto";
import { betterAuth } from "better-auth";
import { mongodbAdapter } from "better-auth/adapters/mongodb";
import type { Db } from "mongodb";
import { LiveError } from "@/lib/live/rtt";
import { database } from "@/lib/mongo/database";
import { looksLikeEmail } from "./emails";
import { mayEnter } from "./invites";

const DAY = 86_400;

export const signInReady = () => {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, OWNER_EMAIL, CRON_SECRET } = process.env;
  return Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET && CRON_SECRET && looksLikeEmail(OWNER_EMAIL));
};

/** Addresses this app is served from. Google separately checks the ones registered with it. */
const hosts = () => {
  const { VERCEL, VERCEL_PROJECT_PRODUCTION_URL: main } = process.env;
  return VERCEL ? ["*.vercel.app", ...(main ? [main] : [])] : ["localhost:*"];
};

const build = (db: Db) =>
  betterAuth({
    database: mongodbAdapter(db),
    baseURL: { allowedHosts: hosts(), protocol: process.env.VERCEL ? "https" : "http" },
    // Made from CRON_SECRET, so there's one less setting. Changing that signs everyone out.
    secret: createHmac("sha256", process.env.CRON_SECRET!).update("sessions").digest("base64url"),
    socialProviders: {
      google: {
        clientId: process.env.GOOGLE_CLIENT_ID!,
        clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
        prompt: "select_account",
      },
    },
    user: {
      /** Runs before an account is made, and every time someone signs in. */
      validateUserInfo: async ({ user }) => {
        if (!user.email || !user.emailVerified || !(await mayEnter(user.email))) {
          return { error: "not_invited" };
        }
      },
    },
    account: { updateAccountOnSignIn: false },
    // Only what the app needs is kept, as its privacy page says.
    databaseHooks: {
      user: { create: { before: async (user) => ({ data: { ...user, image: null } }) } },
      session: {
        create: { before: async (session) => ({ data: { ...session, ipAddress: null, userAgent: null } }) },
      },
      account: {
        create: {
          // Google is only asked who someone is, so there's no reason to keep its keys.
          before: async (account) => ({
            data: { ...account, accessToken: null, refreshToken: null, idToken: null },
          }),
        },
      },
    },
    session: { expiresIn: 90 * DAY, updateAge: DAY },
    onAPIError: { errorURL: "/commute" },
    telemetry: { enabled: false },
  });

let made: { client: Db["client"]; auth: ReturnType<typeof build> } | null = null;

export async function getAuth() {
  if (!signInReady()) throw new LiveError("not_configured", "Sign-in isn't set up yet.");
  const db = await database();
  if (made?.client !== db.client) made = { client: db.client, auth: build(db) }; // New after a reconnect.
  return made.auth;
}
