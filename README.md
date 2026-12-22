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

`MONGODB_URI` must also be set for `npm run build`, because the older `pages/api` routes need it.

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

## Put it on your phone

Open the deployed (https) address on your phone, then:

- iPhone, in Safari: Share, then **Add to Home Screen**
- Android, in Chrome: menu, then **Add to Home screen** or **Install app**

## How it fits together

- `app/page.tsx`, `components/`: the app
- `app/api/live/`: the endpoints the app calls
- `lib/live/rtt.ts`: Realtime Trains sign-in, caching and data mapping
- `lib/stations.ts`: stations and train companies you can pick

The older routes in `pages/api` (`getTrainInfo`, `scrapeDaily`, `compareData`) call the previous
Realtime Trains API, which has been switched off, so they no longer work.
