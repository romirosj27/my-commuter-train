# MyCityQuests: product requirements, version 1.0

This turns the [draft PRD in Notion](https://app.notion.com/p/f5fe831f71cd83ddab4d01898d4d72bb) into something buildable. It answers the draft's open decisions, states the rules the app follows, and lists what is left before launch. Goals, personas, non-goals and success measures are unchanged from the draft.

**Decisions marked "assumed" were made to get version 1 built and need the owner's confirmation.** Nearly all of them are one-line changes in `src/core/rules.ts`.

## Product in one paragraph

A phone app that gives people in Newcastle upon Tyne a handful of small real-world quests each day and week. Do one solo, or be matched with 1 to 3 other people. Confirming a quest earns XP, raises your level and colours in that part of a map of the city.

## Decisions

| # | Question in the draft | Version 1 answer | Status |
| --- | --- | --- | --- |
| 1 | Launch city and age | Newcastle upon Tyne. 18 and over, self-declared | Assumed |
| 2 | Value proposition | Local discovery first. Social is optional and earns no extra XP | Assumed |
| 3 | Formats and matching | Solo; pair (2); squad (starts at 3, up to 4). Matched on the same quest and format. Unmatched after 24 hours: go solo or keep looking | Assumed |
| 4 | Completion | Self-confirmation, at least 5 minutes after joining. From the 6th in a day, a person reviews it. No photos or location | Assumed |
| 5 | Visibility and lifetime | Squadmates see name, level and top thank-you. Chat closes 24 hours after the quest ends. Messages are deleted after 30 days | Assumed |
| 6 | What XP does | 7 named levels, weekly streak, map areas, Squad Cred. Nothing is locked behind XP | Assumed |
| 7 | Who reviews reports | Tooling is built. **The owner must name a person and a response time** | **Open** |
| 8 | Data and retention | See "Data" below | Assumed, needs a privacy review |
| 9 | Stack | React Native (Expo SDK 54), Firebase Auth, Firestore and Cloud Functions in London | Assumed |
| 10 | Quest sourcing | 19 draft quests are included. **Each one must be walked and checked by a person** | **Open** |

## Rules the app follows

- **Rotation:** 3 daily and 5 weekly quests at a time, the same for everyone. Days and weeks (Monday to Sunday) run on Newcastle time.
- **XP:** each quest has a fixed value, plus 25 for the first quest in a new area. The same in every format. Awarded at most once per quest per day or week.
- **Streak:** one accepted quest in a week keeps it. A whole week missed resets it. There is no daily streak, so nobody is pushed out at night or in bad weather.
- **Squad Cred:** thank-yous only. There are no public negative ratings. Others see a person's top thank-you once 3 have been given.
- **Leaving:** allowed at any time. If a group drops below its minimum it goes back to finding people. If someone has already finished, the rest can still finish.
- **Blocking:** takes effect at once. The blocker leaves every shared group but keeps the quest as solo, and the two are never matched again.
- **Reporting:** available for anyone you have shared a group with, including after leaving. The last 20 messages are attached for the reviewer.

## Requirements and status

| Requirement | Priority | Status |
| --- | --- | --- |
| FR-1 Account and onboarding | P0 | Built |
| FR-2 Discovery and details | P0 | Built. Content needs checking |
| FR-3 Participation choice | P0 | Built |
| FR-4 Matching and temporary squads | P0 | Built |
| FR-5 Squad chat | P1 | Built |
| FR-6 Completion | P0 | Built |
| FR-7 XP, levels, streak, map, profile | P1 | Built |
| FR-8 Feedback and Squad Cred | P1 | Built |
| FR-9 Safety and account controls | P0 | Built. Needs a named reviewer |
| Analytics events | | Built, off unless the person opts in. No dashboard yet |
| Push notifications (match found, new message) | | Not built. People have to open the app to check |

## Data

| What | Kept for | Who can read it |
| --- | --- | --- |
| Email | Life of the account | Firebase Auth admins |
| Name, interests, XP, blocked list | Life of the account | The person |
| Name, level, top thank-you in a group | Life of the account | People who were in that group |
| Messages | 30 days | Current group members |
| Reports, with 20 messages | Until the owner sets a period | Reviewers |
| Usage events, under a random ID | Until the account is deleted | Admins |

Location, photos and dates of birth are never collected. Deleting an account removes everything above except reports. The name also stays on the block list of anyone who blocked that person, so that they can still recognise it.

## Before real people use it

1. Name who reviews reports and how quickly, and set a support email.
2. Walk and approve every quest: route, access, opening days, safety notes and permission where needed.
3. Publish a privacy policy and terms. Get UK GDPR and Online Safety Act advice, because the app has user-to-user chat.
4. Decide how long reports are kept.
5. Test on real iPhones, including VoiceOver and large text.
6. Run a closed TestFlight with people you know before opening matching to strangers.
