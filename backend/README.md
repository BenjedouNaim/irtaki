# Irtaki backend — Firebase Authentication and native FCM

The notification transport uses Firebase Admin SDK directly for Android and iOS.
There is no Expo Push Service endpoint, EAS account, Expo project, or Expo access
token in the delivery path. Firebase connects to APNs for iOS.

## Authentication

Enable only the **Google** sign-in provider in Firebase Authentication (standard
Firebase Auth, no Identity Platform upgrade). The mobile SDK owns sign-in,
session persistence and token renewal. It sends the Firebase ID token to
`POST /api/v1/auth/google` as `{ id_token, timezone? }`; successful calls return
the application profile (the same shape as `GET /api/v1/me`). A first sign-in
creates a local `User`; a repeated sign-in returns the same local UUID and
current role. Protected requests use the Firebase ID token as a Bearer token.
No access or refresh tokens are issued by Irtaki. Logout clears the local
Firebase session and unregisters the device for push; Firebase administrator
revocation is available if a user's sessions must be invalidated remotely.

The approved pre-launch cutover starts with a **new empty database**.
The migration deliberately refuses nonempty `users` rather than deleting
or relinking existing accounts. Run migrations on a new database, not an
existing production/development data set. This removes `auth_tokens`,
`password_hash` and `must_change_password`. Do not reuse the old JWT or Mailgun
configuration.

### Supervisor migration

Deploy the role change together with the matching client. The former Admin becomes
a Supervisor with scope `Both`. Resolve any remaining Assistant accounts before
running the migration. The migration stops if one exists. Group assignments now
require only a teacher. After migration, supervisors with scope `Both` can promote
an onboarded User to Supervisor with an explicit `Male`, `Female` or `Both` scope.
Gender-specific supervisors see matching groups and users, including users without
a group. Accounts without a recorded gender are visible only to `Both`.

### Initial reference data and supervisor

After migrating the fresh database, seed only the notification categories and
Quran reference data (no fixture accounts):

```bash
npm run seed:reference
# Or in the built API container:
node dist/seed/run-seed.js --reference-only
```


After the intended administrator has authenticated with Google, copy their UID
from Firebase Console → Authentication → Users. On the backend host, with the
correct environment and database explicitly selected, run:

```bash
npm run seed:admin -- <firebase-uid>
# In the built API container (no dev dependencies):
node dist/seed/provision-admin.js <firebase-uid>
```

This verifies that the Firebase account is enabled and Google-backed, and
provisions the first supervisor with scope `Both` at installation. If the account has already signed
into Irtaki, its local role must still be User. A different existing supervisor
causes the operation to refuse. Never run the development fixture seed against
production. Firebase console IAM access does not confer application supervisor access.

## Onboarding (existing students and registrations)

After Google sign-in, a new User completes `GET /api/v1/onboarding` (status),
`POST /api/v1/onboarding/check-phone` (existing-student phone claim precheck),
and `POST /api/v1/onboarding` (final profile and coverage submission). The
phone-check response deliberately does not reveal if an unclaimed roster number
exists or disclose its group. The final transaction claims an eligible roster
entry, creates the membership, sets the role, and seeds program coverage, or
stores a registration for administrative follow-up. The profile and the two
non-overlapping initial coverage sets live in `onboarding_registrations`;
`student_roster_links` holds the canonical E.164 phone-to-group mapping and
permanent claimant. Both tables are installed by the onboarding migration.

Onboarding does not import the CSV or seed roster data. Use a separately
reviewed import when real group IDs are established. Until then, unmatched
registrations remain Users. Registration and profile completion are required
before staff promotion. The center intentionally chose phone matching without
ownership verification; the deployment review should explicitly account for
that trust assumption. No new notification or payment rule is implemented.

## Deployment environment

Update the deployment environment using `backend/.env.example`; do not deploy
its development database defaults as production secrets. Existing database,
timezone, and monitoring settings still apply.

Set `FCM_SERVICE_ACCOUNT_JSON` to the **complete JSON content** of the Firebase
service-account key, not its path and not `google-services.json`. In Coolify's
runtime environment editor, paste raw JSON without surrounding dotenv quotes.
For a dotenv file, use a single-line, single-quoted JSON value, preserving the
literal `\n` escapes inside `private_key`. Never use `EXPO_PUBLIC_*` for this key.

Enable Firebase Cloud Messaging API v1 in the same Google Cloud/Firebase project.
The service account needs permission to send FCM messages (Firebase Cloud
Messaging API Admin is the dedicated role) and read Firebase Authentication
users (Firebase Authentication Viewer), so the backend can verify token
revocation and disabled accounts. For iOS, upload an Apple APNs
authentication key in Firebase Project settings → Cloud Messaging → iOS app
configuration. The backend uses the same service-account configuration for both
platforms; no separate backend APNs sender or Apple key is needed.

Production boot requires FCM credentials. An empty value is allowed in local
development/test; dispatch is then recorded as `Failed`, rather than pretending
it was delivered. Malformed service-account configuration fails validation without
printing the credential. Restart the backend after changing deployment secrets.
No local `.env` files or real Firebase credentials are supplied by this change.

## Notification contract

Only membership removal (N-08) is dispatched. It cannot be muted.
Historical notification records are retained. Application data remains exactly
`{eventType, resourceId}`. The user approved a generic Arabic title/body in the
FCM notification envelope on 2026-11-01, allowing the OS to display alerts while
the app is closed. It never includes a name, report, score, metric, or amount.
The app uses fixed generic text for foreground/local alerts too.

`Sent` in `notification_log` means **FCM accepted the message**, not confirmed
device delivery/display. Transient transport failures receive one application
retry; invalid/unregistered tokens are invalidated. Credential, APNs setup,
payload, and rate-limit failures do not invalidate healthy device tokens or
receive an immediate retry. Provider error codes are logged without raw provider
messages or tokens. Firebase SDK transport requests may perform their own retries;
the adapter bounds each application's wait to ten seconds without cancelling an
already accepted Firebase request, so duplicate delivery remains possible.
Notification failure never blocks the business action that triggered it.

Existing Expo tokens are retired when encountered; updated native apps register
FCM tokens through the existing `POST /devices` endpoint. There are no new API
endpoints, database migrations, or notification categories.

The native app setup and physical-device verification checklist are in
[`mobile/README.md`](../mobile/README.md). Baseline transport/EAS statements and
the strict two-field envelope wording in `docs/SA.md`, `docs/TS.md`, and
`docs/SAS.md` are superseded by the explicitly approved transition above.
Reconciliation of those specifications remains a separate documentation task.

---

<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

### Integration tests

The integration suite (`*.integration.spec.ts`, run by `test:e2e`) needs a real
PostgreSQL. TS §34 puts constraints, triggers and partial unique indexes in
scope and pins the level to "a real (test) Postgres via Docker Compose" — a
lighter substitute would not exercise them, so SQLite and mocks are ruled out.

It also needs a database of its own. `DB_NAME` has no default and nothing is
guessed for you (ISS #145), and the suite's teardown helpers empty whole tables
— `notification_log` and `audit_entries` are deleted wholesale — so a run
pointed at the development database `irtaki` destroys data that is not the
suite's. The purge helpers refuse to run against that name, but the database to
use is still yours to supply:

```bash
# create a database dedicated to the suite (postgres from docker-compose.yml)
$ docker compose exec postgres psql -U irtaki -d postgres -c "CREATE DATABASE irtaki_test;"

# migrate it, then seed it — most suites borrow the seeded supervisor with scope Both
$ NODE_ENV=test DB_NAME=irtaki_test npm run migration:run
$ NODE_ENV=test DB_NAME=irtaki_test npm run seed

# run the suite against it (a single spec: append its path)
$ NODE_ENV=test DB_NAME=irtaki_test npm run test:e2e
```

Integration tests mock only the external Firebase identity verifier; protected
API requests and authorization still run against real PostgreSQL. The fixture
seed uses synthetic Firebase UIDs that cannot authenticate in production.

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
