# MyCityQuests

Small real-world quests around Newcastle upon Tyne, solo or with people you're matched with. An iPhone (and Android) app built with Expo and React Native.

- [Product requirements](docs/PRD.md)
- [Going live: Firebase, TestFlight and the App Store from Windows](docs/GO-LIVE.md)

## Try it on your iPhone from Windows

1. Install [Node.js](https://nodejs.org) (the LTS version) on the PC, and **Expo Go** from the App Store on the iPhone.
2. In PowerShell, in this folder:

```powershell
npm install
npx expo start
```

3. Point the iPhone camera at the QR code. The phone and PC must be on the same Wi-Fi. If it won't connect, use `npx expo start --tunnel`.

Press `w` to open it in a browser instead.

With no setup the app runs as a **demo**: everything stays on the device and squadmates are simulated. Adding Firebase settings switches it to real accounts and real matching.

## How it fits together

| Folder | What's in it |
| --- | --- |
| `src/core` | Every rule: matching, XP, streaks, safety. `rules.ts` has the numbers, `catalogue.ts` the quests, `engine.ts` the actions |
| `src/backend` | Demo mode (on the phone) and live mode (Firebase), behind one interface |
| `src/app`, `src/ui` | Screens and components |
| `functions` | The Cloud Function that runs `src/core/engine.ts` on the server, and the operator tool |
| `firestore.rules` | The app can only read. All changes go through the function |

## Checks

```powershell
npm run typecheck
npm test            # rules
npm run test:live   # Firebase emulators: security rules, functions, matching. Needs Java
```
