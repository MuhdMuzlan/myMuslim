# myMuslim production setup

## Local preview

Use Node 24 or later. On a clean checkout run `npm ci` and `node scripts/keys.mjs --local` once. The current workspace already has local credentials. Keep .env.local and .local/pg private. The embedded PostgreSQL server is for development only.

1. Run `npm run db:local` in one terminal. Leave it open.
2. In another, run `npm run db:migrate`, `npm run build`, then `npm run preview`. Use [localhost](http://localhost:3217) with this exact hostname.
3. In a third terminal run `npm run worker`. Do not start duplicate services if the preview is already running.

## Public deployment

I chose Railway for the Next.js process, PostgreSQL and a continuously running notification worker. Use a separate staging project before opening registration. Local accounts remain local.

1. Create a [Railway account](https://railway.com/) and a project. Review pricing before activation. For repository deployment put the unpacked source archive in a [private GitHub repository](https://github.com/new) and connect it to Railway. Keep local credentials, data and unrelated workspace files out of the repository.
2. Add [PostgreSQL](https://docs.railway.com/guides/postgresql). Use the service Variables tab to reference the database's DATABASE_URL in both services. Keep the database private.
3. Add a [Next.js service](https://docs.railway.com/guides/nextjs) using Node 24. Build with `npm run build`, set pre-deploy to `npm run db:migrate` and start with `npm start`. Generate a public HTTPS domain. Set BETTER_AUTH_URL to the exact origin without a path. Use this origin for login and API requests.
4. Find the generated production values in the ignored file `.env.production-keys` on this computer. Set BETTER_AUTH_SECRET, VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY on the web service and add VAPID_SUBJECT with the same monitored contact as the worker. The web service sends test pushes. Store secrets only in your host’s variable settings or a private secret manager. Never paste them into chat or commit them. From a clean source archive use `npm run keys` after installation to generate a fresh set if needed. Keep the same values across releases. Rotating push keys requires resubscription.
5. Create a second service from the same source. Use `npm run worker` as its start command, one always-on replica and no public domain. Set DATABASE_URL, BETTER_AUTH_URL, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT using a monitored contact such as `mailto:ops@yourdomain.com`. Use the same web origin and public key as the web service. The worker checks every 30 seconds with two minutes of catch-up. A five-minute cron job would miss reminders.
6. In [Resend Domains](https://resend.com/domains) add a domain or subdomain you own. Publish the DNS records shown by Resend and wait for verification. Create a sending-only key in [API Keys](https://resend.com/api-keys). Set RESEND_API_KEY and MAIL_FROM on the web service. MAIL_FROM can be `myMuslim <hello@yourdomain.com>` using the verified domain. Redeploy. See [domain verification](https://resend.com/docs/dashboard/domains/introduction).
7. Visit /api/account while signed out. Both configured and emailEnabled should be true. Public registration stays closed until the two email variables are present. Confirm actual email delivery, verification links, password resets and session invalidation. Local registration works without email verification. [Better Auth](https://better-auth.com/docs/integrations/next) uses the same PostgreSQL database.

## Community setup

**Committee publishing.** Register two separate users and confirm their authority with the masjid. Each can find their account ID in Account. Configure EDITOR_IDS and REVIEWER_IDS on the web service using comma-separated IDs. Redeploy. In Manage listings the editor submits a programme with an optional HTTPS Infak link. An independent reviewer checks details and the donation destination directly with the mosque before approving. The author or reviewer may withdraw it. Approval and withdrawal are recorded. Remove IDs and redeploy to revoke privileges.

**Automatic feed.** Ask the mosque for a stable, public HTTPS JSON URL. Set MOSQUE_FEED_URL to that URL. Use the following structure with stable IDs, Malaysia time and up to 500 records. Remove cancelled items or include their full record with cancelled set to true. A later duplicate ID supersedes the earlier record.

```json
[{"id":"class-1","mosque":"Example Masjid","title":"Evening class","speaker":"Example speaker","start":"2027-01-22T19:30","cancelled":false}]
```

The server accepts event metadata only from this source. Donation links require committee review. Allow five minutes of server caching plus two minutes for the page refresh. Saved copies and calendar imports remain independent of future changes. No sample listings appear in the public feed. QR Infak uses an external directory. The app does not process payments.

## Notifications and existing services

Choose your prayer area on Home. Sign in, confirm your area in the signed-in profile, then open the bell beside Account, choose prayer notifications and quiet hours and opt in on each device. Select Send test alert. This sends a direct push even during quiet hours. A test push does not verify scheduled delivery. Test with a goal five minutes ahead and the app closed. Use the Home Screen app on a supported iPhone. Check notification clicks, unsubscribe, permission denial and midnight rollover. [Web Push](https://github.com/web-push-libs/web-push) uses generated keys. No additional push account is needed. Calendar export remains available.

[JAKIM](https://www.e-solat.gov.my/), [MP3Quran](https://api.mp3quran.net/v4/surahs/67/text) and [Al Quran Cloud](https://api.alquran.cloud/v1/surah/67/en.sahih) worked without keys. Confirm permitted distribution, content rights and quotas before a broad rollout. Qibla, microphone practice, Tasbih counting and zakat calculations run locally. Signed-in progress and reminders sync. Financial inputs, precise location and microphone audio stay out of the application database.

## Verification and rollback

- Run `npm run typecheck`, `npm run build` and `npm test` with the preview running for the tests. Use `npm run test:accounts` only with the local database and port 3220 free. It creates and removes disposable identities. Run `npm run worker -- --once` in an isolated environment for a single dispatch cycle.
- Guests can copy selected reminders after sign-in. Other guest records import by explicit action and fill missing categories. Redeploy the worker with the web app so catch-up skips alerts scheduled in quiet hours. The shared circle is separate from personal progress. Each user can join one current circle. Offline mode uses guest data. If a sync conflict appears, copy unsaved changes before reloading.
- On staging verify real email delivery and sync between two phones. Test iOS and Android installation, keyboard navigation, screen readers, offline reading, microphone and location permissions, streaming and background delivery. Have local reviewers check the religious content, observances and zakat guidance.
- Enable scheduled PostgreSQL backups. Restore a snapshot into a separate staging database with delivery disabled. Verify accounts, memberships and progress. Set retention and privacy policies for worship records and subscriptions. Monitor upstream errors and worker health without logging personal payloads.
- Record the last working web and worker versions and take a pre-migration backup. Pause delivery before rollback. Redeploy both prior versions and check schema compatibility. If restoration is needed, restore to a separate instance and reconcile newer changes before switching traffic.

Public deployment, a live mosque source, hosted backup restoration and real-device delivery remain open acceptance checks.


## Phase 3 upgrade

Run npm run db:migrate on the target database before deploying the new web build. Stop earlier versions from issuing invitations during the change. The migration preserves still-valid legacy invitation digests and existing completion records. Run the same migration on staging first and verify a backup before changing production.

No new API key is required for reservations, handoffs, codes, or event search. Each relative needs a separate myMuslim sign-in. Public access from different devices requires the hosted HTTPS origin, PostgreSQL and verification email setup above. Send codes using your own messaging app. No messaging service credentials are needed. Automatic masjid listings remain optional. Configure MOSQUE_FEED_URL or ask an authorised editor and a separate reviewer to publish listings.

## Phases 4A and 4B

Run npm run db:migrate before deploying the web release. This adds nullable offered and starting fields to juz_reservations. Private positions use the existing account storage. No additional API keys or accounts are required. Test a fresh sign-in, a family handoff and an installed app update on staging before rollout.



## Upgrade to Phase 5

Back up PostgreSQL and run npm run db:migrate before replacing the web app and worker. Redeploy both services together. The schema adds Surah Night sessions, turns, a cleanup trigger for departing members, Tadarus assignment IDs and per-device family notification consent. The existing worker runs the weekly rollover and sends opt-in reminders. Keep the worker running even when no one has subscribed. Existing subscriptions default to family alerts off. Use the same VAPID settings as before. No new vendor or API credentials are needed.

Test two separate accounts on HTTPS after deployment. Verify opt-in, quiet hours, member removal, stale turn rejection and anonymous lock-screen text. Check speaker playback and microphone permission handling on physical phones. State authority buttons navigate to external sites. The app never handles zakat payments.

## Phase 6 upgrade

Back up PostgreSQL and run `npm run db:migrate` before deploying the new web build and weekly worker together. This adds a private ayah marker for the current reader, a database trigger to clear it on reassignment or completion, and account-specific notices for reopened turns. Notices appear on the family board until dismissal or session rollover. They require no push permission. No additional credentials are required.

On two devices, sign in to different family accounts. Have a member save a place and reload, then check the owner's view. Only the reader should see the saved ayah. Reopen the turn from the owner's board, verify the reader's notice and check that a stale completion is rejected. Check microphone permissions over HTTPS and confirm weekly rollover with the worker running.
