# My Commuter Train

A phone app showing live times, platforms, delays and cancellations for your train. It opens on
Newcastle to York with TransPennine Express; tap **Change route** for anything else.

It is an installable web app (Next.js), with live data from the
[Realtime Trains API](https://realtimetrains.github.io/api-specification/).

## Connect live data

1. Sign up at <https://api-portal.rtt.io> and create a token. The free plan is for personal,
   non-commercial use and allows up to 10 requests a minute.
2. Set it as `RTT_TOKEN`, in `.env.local` for development and in your host's environment variables
   when deployed. Never expose it to the browser: Realtime Trains revokes tokens found in user apps.

`MONGODB_URI` must also be set for `npm run build`, because `pages/api/trains` and the alerts use it.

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

On weekdays, from 90 minutes before each usual train, the app emails you if it is cancelled, 5 or
more minutes late, changes platform, stops calling at your station or is missing from the live
times. It emails again only when something changes.

Set these where the app is hosted, for the production deployment:

| Variable | Value |
| --- | --- |
| `ALERT_TRAINS` | Timetabled departures, UK time, such as `NCL-YRK 07:00, YRK-NCL 17:05` |
| `ALERT_EMAIL` | Where alerts go. Defaults to `NOTIFY_EMAIL` |
| `NOTIFY_EMAIL`, `NOTIFY_PASSWORD` | The Gmail account that sends them, and an app password for it |
| `CRON_SECRET` | A long random value, such as the output of `openssl rand -hex 32` |
| `MONGODB_URI` | Remembers what has been sent |

To send through another mail provider, set `SMTP_URL` instead of `NOTIFY_PASSWORD`.

Then on GitHub, under **Settings > Secrets and variables > Actions**, add the variable `ALERTS_URL`
(the production address, such as `https://your-app.vercel.app`) and the secret `CRON_SECRET` (the
same value). Once the code is on the default branch, open **Actions > Train alerts > Run workflow**
to send a test email.

GitHub runs the check about every 5 minutes, but can run late or skip a turn when busy, and pauses
schedules after 60 days without activity in a public repository. For tighter timing, have any
scheduler send a `POST` to `/api/alerts/check` with the header `Authorization: Bearer <CRON_SECRET>`.

## Put it on your phone

Open the deployed (https) address on your phone, then:

- iPhone, in Safari: Share, then **Add to Home Screen**
- Android, in Chrome: menu, then **Add to Home screen** or **Install app**

## How it fits together

- `app/page.tsx`, `components/`: the app
- `app/api/live/`: the endpoints the app calls
- `lib/live/rtt.ts`: Realtime Trains sign-in, caching and data mapping
- `lib/stations.ts`: stations and train companies you can pick
- `lib/alerts/`: when to email, and what it says
