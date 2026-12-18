# myMuslim development plan

## Founder review · Phase 1
     
Home groups prayer times, reminders and tools under myIbadah, saved reading and private progress under myQuran, and masjid events, Infak and shared Tadarus under myCommunity. Confirm a district to load times. Enable prayer alerts separately on each device. The old zone default is ignored. Qibla requires device or manual coordinates. Tap a prayer to log it and tap it again for timing, congregation or undo. The eye control hides totals. The notification bell shows device status and offers a test push after subscription.
     
Automated verification covers next-prayer rollover, legacy data, simultaneous on-time and congregation flags, zone validation and subscription preferences. Phone-sized browser testing does not verify physical device permissions or background delivery. See [Production setup](PRODUCTION.md).
     
## Release 1 · Personal dashboard

The supplied myMuslim HTML is the feature reference. The phone frame, simulated status bar and preview selector are replaced by one responsive interface. The main route lives in app/(home) so the public address stays /. Feature controls open inline or in native dialogs. Full-screen workflows use Next.js routes. Guest progress stays in this browser. Account sync and community publishing are described in [Production setup](PRODUCTION.md).

| Owner folder | Delivered behavior | Release check |
| --- | --- | --- |
| app/(home) | Desktop grid, mobile navigation, quick tools and Ramadan switch | Resize from 390 to 1280 pixels, use each navigation link |
| features/prayer-times, app/prayer-times, app/api/prayer-times | JAKIM times, zone selection, weekly table, daily prayer status | Compare a zone with JAKIM, change zone, try offline, cross midnight and check next Subuh |
| features/islamic-dates | Hijri date from the schedule and recurring observances | Check the end of Zulhijjah and confirm observances with local authorities |
| features/reminders | Daily goals, category, MYT, check-off, deletion, repeating calendar export | Reload, import an ICS file, verify daily recurrence and reset at midnight |
| features/fasting | Editable Qada balance and separate dated Ramadan log | Verify limits, duplicate protection, undo and mode changes |
| features/zakat | Selangor savings estimate for one Hijri haul using a user-supplied threshold | Check below, at and above nisab and blank inputs |
| features/events | User-entered masjid events, speaker and 15-minute calendar alert | Import once, verify date and recipient calendar, then delete test event |
| features/tadarus | Private 30-juz tracker in myQuran | Mark and unmark nonconsecutive juz, reload and finish all 30 |
| features/reader, app/read | Search, text sizing, bookmarks, saved position, direct ayah practice | Open Al-Mulk and resume an ayah after reload |
| features/studio, app/studio | Listen & follow, Hafazan, Drill and local microphone practice | Exercise permission denial, audio loading and microphone cleanup on a phone |
| features/learn, app/learn | Lessons and review schedule | Complete one lesson and check saved progress |
| features/qibla | True-north bearing from device or manual coordinates | Compare Shah Alam with a reference bearing and deny location |
| features/tasbih | Persistent count, undo, rounds and reset | Check 32, 33 and 34 |
| features/infak | External QRMasjid directory | Verify the destination and intended committee independently before payment |

### Data and access

- [JAKIM e-Solat](https://www.e-solat.gov.my/index.php?r=esolatApi/takwimsolat&period=week&zone=SGR01) returned weekly data without credentials. The server restricts zones to the [zone list](https://api.waktusolat.app/zones), validates times and requests four-hour revalidation. Recheck the zone list and confirm production usage limits before a large rollout.
- [MP3Quran](https://api.mp3quran.net/v4/surahs/67/text) and [Al Quran Cloud](https://api.alquran.cloud/v1/surah/67/en.sahih) provide the reader data. The catalogue and Al-Fatihah ship locally. Other chapters need a successful online load before browser caching can help. Streaming audio requires connectivity. Validate text, attribution, permissions and timing coverage before distribution.
- [Lembaga Zakat Selangor](https://www.zakatselangor.com.my/zakat-wang-simpanan/) is the calculator reference. Users supply current nisab. The app does not store savings inputs or process money.
- [QRMasjid](https://jiwaamal.org.my/qrmasjid/) is external. The app makes no verification claim about individual committees.
- Browser storage can be cleared. Calendar imports are independent copies. Deleting an in-app record does not cancel imported alerts.

## Release 2 · Account and community services

| Folder | Scope |
|---|---|
| features/account, app/api/account, app/api/auth | Better Auth, synced personal records, revision checks, guest import, export, deletion |
| features/family-circle, app/api/circle | Single-use invitations, removal, cycles and shared completions |
| features/events, app/api/events | HTTPS JSON feed, independent approval, withdrawal and Infak links |
| features/notifications, app/api/notifications, scripts/worker.mjs | Web Push, device preferences, daily goals, event and prayer alerts, quiet hours |
| server, scripts | Database schema, local development service, migrations and integration checks |

Follow [Production setup](PRODUCTION.md) for deployment, required accounts and outstanding device checks.


## Phase 2 · myQuran

Open /#quran and choose Edit goals. Daily targets default to five ayat read, two recall attempts on distinct ayat and one lesson or review. A zero target still tracks activity. Daily counts reset at midnight in Malaysia. The seven-day view retains totals, while the review schedule continues across weeks. Guest data stays in this browser. Signed-in users use the existing account database.

- Reader at /read supports single-ayah and continuous reading, English translation visibility, Arabic sizing, bookmarking, direct references, individual playback and Hafazan links. Mark read toggles credit. Continuous reading moves the resume marker forward within the surah.
- In /studio choose Hafazan, try reciting, request a word if needed, then reveal and rate. Try again is due immediately. Remembered schedules reviews after 1, 3, 7, 14 and 30 days, then every 30 days. Early practice never advances the interval. Passage progress counts ayat with future review dates. Choose Any surah to remove the passage goal while keeping the review schedule.
- A finished lesson or review at /learn counts once per distinct lesson per day. The lesson quiz has a separate review schedule.
- New source folders are features/goals and features/hafazan. The reader bundles Amiri Quran via Fontsource. Individual ayah playback streams Mishary Alafasy from https://everyayah.com/data/Alafasy_128kbps/ using three-digit surah and ayah numbers. No new service credentials or schema migration are required. Readers contact third-party content providers directly. Check access and redistribution terms before public distribution.
- For release QA, verify microphone permissions, audio interruptions, text rendering, installed PWA updates and sign-in on physical iOS and Android devices over HTTPS. Recall ratings are self-assessed. No voice scoring service receives recordings.


## Phase 3 · myCommunity

Family Tadarus lives in features/family-circle. Each signed-in member can join one circle. An owner creates separately labelled, single-use codes and shares each privately. Copy the code before navigating away. The owner can still see the label and expiry, and revoke the code later. Only the digest is stored. Active codes expire after 24 hours. The board refreshes every 12 seconds while visible and has a manual refresh button.

Select an available juz and reserve it. Read opens the selected range without moving your private myQuran position. The ranges are bundled from [Quran.com juz metadata](https://api.quran.com/api/v4/juzs). Mark read counts toward your private daily goal. Mark complete on the board updates the shared total. There is no automatic completion. Only the reader or owner can undo it. Release frees the juz. Offer handoff keeps the reservation until the named member accepts. A handoff can include a next ayah with explicit confirmation. Removing a reader releases their reservations. A cycle reset changes the cycle number and clears current reservations. Stale writes are rejected.

The board shows names for coordination and group completion without individual totals. Prayer records, bookmarks and lesson history are excluded from the circle response. Masjid search covers title, speaker and mosque across upcoming listings and saved copies.

For a family pilot use three separate test members. Race to reserve one juz, offer and decline it, accept a second offer, finish and undo, remove a member and start a new cycle. Check whether members can explain which records are private. Run npm run test:accounts against the local isolated database for scripted checks.


## Phases 4A and 4B · Reading and navigation

The four destinations in components/PrimaryHeader.tsx stay in order on every page. Read, Studio and Learn share a local switcher. Family links carry the juz through the tools. Returning to the board selects that juz. The reading card comes before the daily plan on Home. Open Last 7 days to see daily counts.

Pin marks a private position. Personal reading uses its original position key. Family reading has a separate pin per juz for the current account, circle and cycle. Guests opening a juz directly have browser-only pins. A new circle or cycle ignores older positions. When the circle service is unavailable the reader indicates session-only mode. The board offers Resume and Start from beginning. Previewing does not reserve or complete a juz.

The handoff form can optionally specify a next ayah. The server validates that it lies in the current juz. The sender confirms sharing and only the sender and recipient can see the pending reference. Once accepted, the recipient can return to that starting point or use their own pin. No private bookmarks or pins are included in the circle response.

Regression checks include opening myQuran from a scrolled phone page, verifying the selected ayah is visible, pinning 2:150 in Juz 2, reloading, opening Studio, returning to the selected family juz and verifying the personal reader position is unchanged. Run npm test with the preview running and npm run test:accounts with the isolated local database.


## Phase 4C · Alerts and privacy

Choose a district on Home or Weekly timetable to unlock prayer logging. A green bell indicates a device subscription. Check the prayer strip for the separate prayer preference and any quiet hours affecting the next prayer.

After sign-in, choose which guest reminders to copy, or skip to notification settings. Reopen the picker through Account → Review guest reminders. Matching IDs or matching titles, times and categories are skipped. The guest list stays on the browser. Other guest progress uses the existing missing-category import.

Test Qibla with latitude 95 and longitude 101, then correct latitude to 3 and check for 292.7° from true north. Personal events stay in the private list. Publishing still requires committee review.

## Phases 4D and 4E · Hafazan and family reading

The founder review does not assign phase letters to the remaining work. This release groups learning feedback under 4D and family coordination under 4E.

In daily goals choose a passage, then open Hafazan. Try again and Remembered both count once per ayah per Malaysia day. A retry is due immediately. The passage tally counts ayat remembered and not yet due. Use the passage selector to inspect each ayah and jump to it without revealing the text. Verify an unsuccessful attempt followed by a successful rating on a different ayah gives two practised and one remembered.

A family reader refreshes the assignment every 15 seconds while visible and on return. A new cycle or changed circle suspends pin saves until reopened. A lost reservation offers another available juz for inspection. Selecting the suggestion does not reserve it. A handoff can suggest the ayah after a private pin, including across surahs within the same juz. The sender must choose the suggestion and confirm before sharing it. No suggestion appears at the end of the juz.

For release checks run npm test and npm run test:accounts against the isolated local preview. Deploy the web app with the updated service worker. No schema or account changes are needed for 4D or 4E.

## Phases 5A and 5B · Family Surah Night

In myCommunity, create or join a family circle. The owner can schedule one active Surah Night independently of the 30-juz cycle. The start is a meeting time. Members can claim a turn, practise early, follow along, or read asynchronously. Choose any surah, 1 to 30 turns (bounded by ayah count), and adjust the part endings. MYT applies to scheduling. The weekly worker reopens completed boards when the next weekly time arrives. Missed weeks are skipped and an unfinished board stays open. Closing a session clears its turns and stops recurrence.

Under Alerts, opt in to family reminders on each device. This uses existing Web Push keys and quiet hours. Pending offers appear on the dashboard and individual readers must explicitly accept. A turn stays with the sender until accepted. An accepted turn begins at the shared reference. The recipient can release the remaining passage. Reading a preview never awards completion. The Surah Night board stores no personal lessons, recordings, prayer logs or bookmark history.

Regression test with two members. Reserve ayat 6 through 10 in Al-Mulk and hand off from 9. Check that only 9 and 10 open for the recipient, decline or accept, finish and undo. Verify no change in private or shared khatam counts. The integration suite additionally tests stale edits, competing claims, owner permissions, weekly rollover and membership removal.

### Official services

Zakat uses the prayer district as an editable suggestion. It never chooses a payment authority on the user's behalf. The savings estimate is specific to Selangor. No form amounts are put in outbound URLs. Check the [JAWHAR directory](https://www.jawhar.gov.my/en/zakat-and-general-source-mal/zakat-management-agencies/) when maintaining features/zakat/authorities.ts. Some directory links have moved. Perak links to the [MAIPk payment portal](https://ezakat.maiamp.gov.my/zapar/), Sabah to [MUIS](https://appszakat.sabah.gov.my/) and Kedah to [LZNK](https://www.lznk.com.my/bayaran-zakat/). Verify final HTTPS hosts and certificates before releases. Prayer times, dates and Qibla link to [JAKIM e-Solat](https://www.e-solat.gov.my/).

## Phase 6A and 6B

Home renders features/today with shortcuts from the existing circle and Surah Night components. These reuse the current board data and controls. A marker changes only the active reader's private position. The shared resume ayah changes only on accepted transfers. Reopening a turn cancels an offer and returns the turn to the group. The integration suite covers permissions, clearing saved places, notices and conflicts.

Run npm run db:migrate first, then npm run build and npm run preview. With the local database running, use npm test and npm run test:accounts. Allow the local sign-up rate limit to reset between repeated account tests.
