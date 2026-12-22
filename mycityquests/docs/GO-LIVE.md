# From demo to the App Store, using a Windows PC

You never need a Mac. Expo builds the iPhone app on its own Macs in the cloud.

What it costs: an [Apple Developer Program](https://developer.apple.com/programs/) membership (paid yearly), and Firebase's pay-as-you-go plan, which Cloud Functions require. Set a budget alert. Check current prices before you sign up.

Commands are for PowerShell, run in the `mycityquests` folder.

## 1. Create the backend (Firebase)

1. At <https://console.firebase.google.com> create a project and upgrade it to the Blaze plan.
2. Authentication: turn on Email/Password. In its password policy, require at least 8 characters.
3. Firestore Database: create it in production mode in `europe-west2` (London).
4. Project settings, Your apps: add a **Web** app. Copy `.env.example` to `.env.local` and fill in the values it shows you.
5. Deploy:

```powershell
npm install --prefix functions
npx firebase-tools login
npx firebase-tools deploy --project YOUR-PROJECT-ID
```

6. Load the quests. In Project settings, Service accounts, generate a private key. Save it **outside** this folder and never share or commit it.

```powershell
$env:GOOGLE_APPLICATION_CREDENTIALS="C:\path\outside\the\project\key.json"
$env:GCLOUD_PROJECT="YOUR-PROJECT-ID"
npm --prefix functions run operator -- seed
```

Restart with `npx expo start --clear`. The app now asks for an email and password instead of offering the demo.

## 2. Day-to-day operation

With the same two variables set:

```powershell
npm --prefix functions run operator -- queue               # open reports and completions to check
npm --prefix functions run operator -- suspend REPORT_ID   # or: dismiss REPORT_ID
npm --prefix functions run operator -- accept COMPLETION_ID   # or: reject COMPLETION_ID
npm --prefix functions run operator -- pause QUEST_ID      # or: resume QUEST_ID
```

## 3. Build for iPhone

1. Create an account at <https://expo.dev>.
2. In `app.json`, change `com.mycityquests.app` to an identifier you own. It can't be changed after release.
3. Give the cloud build the same values as `.env.local`. Repeat this for each one, choosing "Plain text":

```powershell
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest env:create --environment production --name EXPO_PUBLIC_FIREBASE_API_KEY --value "..."
```

If you skip this step, the store build will run in demo mode.

4. Build and send it to TestFlight:

```powershell
npx eas-cli@latest build --platform ios --profile production --auto-submit
```

Sign in with your Apple Developer account when asked. Expo handles the certificates. Install Apple's TestFlight app on your iPhone to try the build.

## 4. App Store review

Because the app has chat between users, Apple expects reporting, blocking and a published contact (all built, once `EXPO_PUBLIC_SUPPORT_EMAIL` is set), and someone who acts on reports quickly. You will also need a privacy policy link, screenshots, an age rating and a test account for the reviewer.

## Later

The app is on Expo SDK 54 because that is the newest version the App Store's Expo Go app can open. Once you are on TestFlight builds you no longer need Expo Go and can upgrade.
