# My Commuter Train

A phone app showing live times, platforms, delays and cancellations for your train. It opens on
Newcastle to York with TransPennine Express; tap **Change route** for anything else.

- **Right direction:** shows trains to work in the morning and home from midday.
- **Is it worth waiting?** When your train is in trouble: wait, take another train or work from home,
  with arrival times and whether you may be able to claim.
- **Delay odds:** the train's record on past weekdays, and whether its incoming train is late today.
- **When to set off:** the latest time to leave, including the extra minutes when your train is late.
  Add your walking times under **Change route**.
- **Delay detective:** tap a late train, then **Why is it late?**, to trace the delay back through
  earlier trains.
- **Commute:** the most reliable day to go in, and what each trip costs, and your train alerts.
- **Delays:** the most delayed passenger train of the day in each region. It watches 24 busy stations
  (`lib/delays/regions.ts`), so it can miss delays elsewhere, and it only uses spare requests.
- **Disruption map:** the same stations on a map, by how many of their trains are late or cancelled,
  with a slider to go back through the day. It shares the requests above, plus one when a station is tapped.
- **Early warning:** says when the train that becomes yours is running late.
- **Live journey:** next stop, countdown and a "get ready" screen, with a link others can follow.
- **My trips:** tracks trains you say you're on, flags possible Delay Repay claims, and keeps
  streaks and badges. Stored on the phone, with an optional backup.
- **Small things:** last train guard, usual platform, short train warning, where to stand and which
  side to sit.

It is an installable web app (Next.js), with live data from the
[Realtime Trains API](https://realtimetrains.github.io/api-specification/).

## Connect live data

1. Sign up at <https://api-portal.rtt.io> and create a token. The free plan is for personal,
   non-commercial use and allows up to 10 requests a minute.
2. Set it as `RTT_TOKEN`, in `.env.local` for development and in your host's environment variables
   when deployed. Never expose it to the browser: Realtime Trains revokes tokens found in user apps.

3. Open `/api/live/status` on your site to check the token and database, and see what your plan
   unlocks.

Realtime Trains allows 100 requests an hour and 1,000 a day on its smaller plans, shared by everyone
using your app and the email alerts. The app checks every minute in the last ten before your train
leaves and less often before that, and slows down further when the allowance runs low. The status
page shows what is left.

Early warnings need a plan with detailed mode, and carriage counts need one with train allocations.
Without them those features stay hidden. Usual platforms and lengths build up in MongoDB one past
day at a time, so they appear after the app has been open for a few minutes.

## Run it

```bash
npm install
npm run dev
```

Without a token, use made-up trains:

```bash
npm run mock
RTT_BASE_URL=http://localhost:4010 RTT_TOKEN=mock-refresh npm run dev
```

`npm test` checks how Realtime Trains data is interpreted.

## Email alerts

From 90 minutes before each train you've chosen, on its days, the app emails you if it is cancelled, 5 or
more minutes late, changes platform, stops calling at your station or is missing from the live
times. It also warns you when the train that becomes yours is running late, and suggests a Plan B.
It emails again only when something changes.

Around 9pm it checks tomorrow's trains against your usual ones, and tells you if today's were late
enough for Delay Repay. It stays quiet when there is nothing to report. To run it on demand, send
the request below with `?evening=1`.

Set these where the app is hosted, for the production deployment:

| Variable | Value |
| --- | --- |
| `ALERT_TRAINS` | Optional. Trains to watch until you choose them in the app, such as `NCL-YRK 07:00, YRK-NCL 17:05` |
| `ALERT_EMAIL` | Where alerts go. Defaults to `NOTIFY_EMAIL` |
| `NOTIFY_EMAIL`, `NOTIFY_PASSWORD` | The Gmail account that sends them, and an app password for it |
| `CRON_SECRET` | A long random value, such as the output of `openssl rand -hex 32` |
| `MONGODB_URI` | Remembers your trains and what has been sent |

To send through another mail provider, set `SMTP_URL` instead of `NOTIFY_PASSWORD`.

Then have a timer, such as the free <https://cron-job.org>, send a `POST` to `/api/alerts/check` with
the header `Authorization: Bearer <CRON_SECRET>`. Every 5 minutes on `*/5 5-22 * * 0-5`, UK time,
suits most commutes. Use the site's public address, not one behind Vercel's login. Add `?test=1` to
the address to send a test alert.

`.github/workflows/train-alerts.yml` can do the same from GitHub, if you add the variable `ALERTS_URL`
and the secret `CRON_SECRET`, but GitHub has been seen to run it only about four times a day.

## Accounts

Live times are open to anyone. Signing in with Google, under **Commute**, adds:

- **Alert trains:** up to 6 each, on the weekdays they pick, with a pause for time away.
- **Backup:** trips, route, ticket and platform spots are copied to your MongoDB while the app is
  open, and restored on a new phone.

Only you and up to 5 people you invite, also under **Commute**, can sign in. Removing someone deletes
their account and what was saved with it. They can also delete it themselves. If you change what the app stores, update `app/privacy/page.tsx`.

To set it up:

1. In the [Google Cloud console](https://console.cloud.google.com), create a project, open **Google
   Auth Platform**, and fill in the app's details with **External** as the audience.
2. Under **Clients**, create a **Web application** with the authorised redirect URI
   `https://<your site>/api/auth/callback/google`.
3. Under **Branding**, give `https://<your site>` as the home page and `https://<your site>/privacy` as
   the privacy policy, then publish the app under **Audience**. Or leave it in Testing, and list
   everyone you invite there as a test user. The app's own invite list applies either way.
4. Set these where the app is hosted, then redeploy:

| Variable | Value |
| --- | --- |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | From the client you created |
| `OWNER_EMAIL` | The Google account you sign in with. It's always let in, and runs the invite list |

`CRON_SECRET` and `MONGODB_URI`, described above, are needed too. Changing `CRON_SECRET` signs everyone
out. The owner's alerts go to `ALERT_EMAIL`, and other people's to the address they sign in with.

Until you change something in the app, your trains come from `ALERT_TRAINS`. After that it's ignored.
On Vercel, sign-in works on `vercel.app` addresses and the project's main domain.

## Phone notifications

The same alerts can appear on your lock screen. Set up the email alerts first, then open the app from
your Home Screen, go to **Commute**, sign in and turn on **Phone notifications**.
iPhones need iOS 16.4 or later. There are no keys to set: the app makes its own and keeps them in
MongoDB, with the addresses of the phones that have joined.

An alert counts as sent if either the email or a notification gets through.

## Put it on your phone

Open the deployed (https) address on your phone, then:

- iPhone, in Safari: Share, then **Add to Home Screen**
- Android, in Chrome: menu, then **Add to Home screen** or **Install app**

## How it fits together

- `app/page.tsx`, `components/`: the app
- `app/api/live/`: the endpoints the app calls
- `lib/live/rtt.ts`: Realtime Trains sign-in, caching and data mapping
- `lib/stations.ts`: stations and train companies you can pick
- `lib/live/planb.ts`, `lib/live/progress.ts`: choosing trains and following a journey
- `lib/live/{options,leave,detective}.ts`: choices when things go wrong, when to set off, and causes
- `lib/delays/`: the worst delays of the day by region
- `lib/history/`: what each train usually does, delay odds and the best day to travel
- `lib/cost.ts`: ticket sums
- `lib/journeys.ts`: trips, claims and badges. Claim limits per company are in `lib/stations.ts`
- `lib/alerts/`: when to send an alert, and what it says
- `lib/accounts/`, `components/session.ts`: signing in, invitations, and what is kept for each person
- `lib/backup.ts`, `lib/backupStore.ts`: combining trips from different phones, and backing them up
- `lib/push/`: phones that get notifications
