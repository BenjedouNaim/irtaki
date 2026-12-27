# Irtaki mobile and web

Native notifications use Firebase Messaging on Android and iOS. React Native and
Expo remain the app framework; **Expo Push Service and EAS are not required**.
`expo-notifications` is used locally for permission requests, Android notification
channels, and foreground notification display; it does not send through Expo.
The web build does not load Firebase native modules or register push devices.

## Privacy policy

`public/privacy.html` is a standalone Arabic HTML page with an embedded icon.
Expo copies it into the web export, and the existing Nginx container serves it
directly at `https://irtaki.chrigui.dev/privacy`, without requiring sign-in.
The account-deletion instructions are at `/privacy#delete-account`.
Redeploy the web container after changing the page or Nginx configuration.

## Firebase setup (Google Sign-In and FCM)

1. Add Firebase to your existing Google Cloud project if needed.
2. In Firebase Project settings → Your apps, register an **Android app** using
   your chosen Android application ID. Download its `google-services.json`.
3. Register an **iOS app** using your chosen bundle identifier. Download its
   `GoogleService-Info.plist`.
4. In Firebase Project settings → Cloud Messaging, upload your Apple APNs
   authentication key for iOS. Configure the corresponding app identifier and
   Push Notifications capability in your Apple Developer account/Xcode signing.
5. Enable the Google provider under Firebase Authentication → Sign-in method.
   Keep Email/Password disabled. Use standard Firebase Authentication.
6. Under Project settings → Your apps → Android, register signing certificate
   SHA-1 and SHA-256 fingerprints for the local debug key, any locally installed
   release build, and the Google Play **app-signing** key (from Play Console →
   Setup/App integrity). The upload key is not the Play app-signing key.
   Local debug builds use the developer-specific `~/.android/debug.keystore`
   (not the Expo template’s shared key).
7. Download the refreshed `google-services.json` after enabling Google and
   adding fingerprints. For iOS development, download the refreshed plist with
   its OAuth client and reversed client ID. Copy the **Web client ID** from
   Authentication → Sign-in method → Google → Web SDK configuration.
8. On the machine that builds the native app, supply the settings documented in
   `.env.example`:

| Variable | Value |
| --- | --- |
| `EXPO_PUBLIC_API_BASE_URL` | Reachable backend API URL, including `/api/v1` |
| `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | Public OAuth web client ID from Firebase |
| `ANDROID_APPLICATION_ID` | Exact package name registered in Firebase |
| `IOS_BUNDLE_IDENTIFIER` | Exact bundle identifier registered in Firebase/Apple |
| `FIREBASE_ANDROID_CONFIG` | Path to `google-services.json` |
| `FIREBASE_IOS_CONFIG` | Path to `GoogleService-Info.plist` |
| `IOS_APNS_ENVIRONMENT` | `development` for debug signing; `production` for distribution |

Paths may be absolute or relative to `mobile/`. Only the target platform's ID and
file are required to build that platform. No identifiers are invented by the app.
These are build settings; changing backend runtime environment values does not
reconfigure an already installed native app. Never put the service-account JSON
or Apple private key in the mobile environment or application bundle.

The backend's service-account JSON is configured separately using
[`backend/.env.example`](../backend/.env.example). Firebase config files for the
mobile apps are different from the private service-account key.

### Browser Google sign-in

Register a Web app in the same Firebase project as the API and add
`irtaki.chrigui.dev` under Firebase Authentication → Settings → Authorized domains.
Set `EXPO_PUBLIC_FIREBASE_WEB_CONFIG` in `mobile/.env` for development and in GitHub
Actions repository variables for the production web build. The value is the
public Web app SDK configuration as JSON, with `apiKey`, `authDomain`, `projectId`,
and `appId`. Use the `authDomain` provided by Firebase. The web Docker build
accepts the same value as a build argument and embeds it in the browser bundle.

## Android force updates (Firebase Remote Config)

The Android app checks the installed native version name (not the JavaScript
bundle version) before mounting its navigator, and checks again when returning to
the foreground. iOS and web are unaffected. Existing Firebase app registration
is reused; there are no additional credentials or backend endpoints.

### Configure the policy

1. Open the same Firebase project used by Android, then **Remote Config → Parameters**.
2. Add a **String** parameter named `min_android_version`. Set its default value
   to `0.0.0` (no forced update) and publish the changes.
3. Release an Android build containing this integration to Google Play. For every
   later release, increase both `expo.version` (three numeric components, e.g.
   `1.1.0`) and `expo.android.versionCode` in `app.json`.
4. Once the desired version is available to **all** targeted users in Google Play
   (not just a staged rollout or a testing track), set `min_android_version` to
   that version and publish. Versions below it see a blocking Arabic screen
   linking to the installed app's Google Play listing; equal and newer versions
   continue normally.

To undo the requirement, lower the parameter or set it back to `0.0.0` and
publish. No backend or app redeploy is needed. Checks use a five-minute Firebase
fetch interval and a seven-second overall deadline, so changes are picked up on
subsequent startup/foreground checks, subject to caching, network and Firebase
throttling. On failure the last activated configuration is used, or access is
allowed if none is available. Missing or malformed version strings do not block.

The policy only affects builds that include the new native integration; older
already-installed releases cannot be retroactively forced to update. Remote
Config is a client-side compatibility gate, not a backend authorization control.
The Firebase Analytics package is a required peer of Remote Config, but analytics
collection is permanently deactivated in `firebase.json` and Android advertising
permissions are excluded in `app.json`. No analytics targeting,
student data, account information or report contents are sent to Remote Config by
the application; Firebase uses its installation identifier and technical metadata
for the service. See [Firebase privacy information](https://firebase.google.com/support/privacy).

Before publishing a higher production minimum, verify on a test Android build
(or separate Firebase test project) that the required screen blocks all routes,
opens the correct store listing, retains a cached block during a network failure,
and recovers when the minimum is lowered or the app is updated.

## Android OTA updates (xprem)

OTA sends signed JavaScript and asset updates to compatible Android binaries.
The self-hosted xprem instance is `https://ota.irtaki.chrigui.dev`, managed
separately in Coolify. No EAS account is required. iOS and web do not run the
Android OTA check.

After creating the xprem app, download its **public signing certificate** to a
local path, then supply these in the ignored native-build `.env`:

- `XPREM_APP_ID`: the app UUID in xprem (not the Google Play package ID).
- `XPREM_CERTIFICATE_PATH`: path to the public X.509 PEM certificate (relative
  to `mobile/` or absolute). Never put the private signing key or publish token
  in the app, `EXPO_PUBLIC_*`, or Git.

The Android release command requires both values, embeds the production channel,
manifest URL and certificate, and uses `expo.version` as the runtime version.
The first OTA-enabled binary must be built and distributed through Google Play.
Older installed binaries cannot receive OTA updates. The embedded bundle remains
available if the server is unreachable. The app checks at launch and foreground
once the required store-update gate allows access, downloads verified compatible
updates, and immediately reloads; a download completed while backgrounded is
applied on foreground or next cold launch. This can interrupt unsaved user input.
No update failure is allowed to block normal app use.

### Automatic publication

`mobile-ci.yml` publishes Android to xprem's `production` branch on successful
mobile CI for a push to `main`, when repository variable `XPREM_PUBLISH_ENABLED`
is `true`. PRs, tags, obsolete main revisions, and non-mobile-only pushes do not
publish. The existing web and backend image workflows are unchanged. The CLI is
pinned to the server version (3.2.8); upgrade the two together.

Set the GitHub repository variables `EXPO_PUBLIC_API_BASE_URL` and
`EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` to the same production API URL and Firebase
Google Web OAuth client ID used by the native release build. Both are public
client configuration; the OTA workflow refuses to publish if either is missing.

`expo.version` is also the compatibility boundary: JS and ordinary assets can
change without bumping it. CI conservatively treats changes to `app.json`,
`app.config.js`, package/lock files, native build/config inputs, signing certs,
and native plugins/modules as requiring an increase in **both** `expo.version`
and `expo.android.versionCode`. This intentionally also covers JS-only package
updates, to favor safe delivery over heuristics. Devices running older native
versions do not receive bundles published for the new runtime. Release that new
binary through Google Play, then raise Firebase's minimum only when it is
available to all targeted users. Do not change the native build environment
(application ID, Firebase config, certificate, native prebuild configuration)
without creating a new runtime version and store build.

Pause future automatic publications by setting `XPREM_PUBLISH_ENABLED=false`.
This does not revoke an already-published update: use xprem's dashboard to
republish the last known-good update or roll back the affected runtime, followed
by a fix on `main`. Test publishing on an internal Android build before enabling production CI;
verify rollback before wider store distribution. See the [xprem publishing guide](https://mercure-technologies.gitbook.io/xprem/eoas/publish-an-update).

Only the native Android app is the current sign-in/distribution target. The
web preview does not perform real sign-in; the iOS App Store policy must be
reviewed before distributing a Google-only iOS app.

## Onboarding

A new User lands directly in the guided onboarding after Google sign-in. The
app collects the mandatory profile, international phone (Tunisia default),
and Quran memorization baselines; program memorization is shown only on the
existing-student path. Drafts are in memory and not persisted across restarts.
The shared AyahRangePickerSheet supports direct numeric entry, accelerated
press-and-hold and surah validation. Android birth date uses the system date picker dialog. Onboarding sheets use Android native-stack form sheets. Matched students go straight to their dashboard;
new or unmatched registrations see the recorded-registration screen.

## Local builds without EAS

Use Node 22 and `npm ci` in `mobile/`. React Native Firebase is pinned to 23.5.0
for compatibility with this repository's Expo SDK 54 / Node 22 setup.
Expo UI is pinned to exactly `0.2.0-beta.9` for SDK 54 native compatibility.

Android requires the Android SDK/JDK tools and a supported device/emulator
with Google Play services. iOS requires macOS, Xcode, CocoaPods, and appropriate
Apple signing. For final notification verification, use physical devices.

```sh
npm run android
npm run ios
```

These commands validate the target platform's Firebase settings and run
`expo run:android` or `expo run:ios`, generating native projects locally.
Forward native CLI options with `npm run android -- --device` or
`npm run ios -- --device`. Use `npm start` for JavaScript iteration after the
native development build is installed. Expo Go does not contain Firebase native
modules and cannot run this integration. There is no EAS login or project setup.

The production API must be reachable by the device. `localhost` on a phone means
the phone itself; use your backend's HTTPS URL (or LAN address for local testing).
Generate a release build and configure app-store signing using the native
Android/Xcode tools; debug builds are not distribution artifacts.

### Signed Android bundle from the terminal

Run in `mobile/` after `npm ci` and the Firebase/environment setup above:

```sh
npm run release:android
```

The command loads the production environment, regenerates Android with Expo
prebuild, and builds an AAB signed by Gradle using your existing upload key.
Android Studio does not need to be open. It selects an installed nvm Node 22
and macOS JDK 21 when available; otherwise use Node 22 and set `JAVA_HOME` to
JDK 21 or 17. Install the Android SDK and set `ANDROID_HOME` for a custom location.

The final verified upload file is `dist/android/irtaki-<version>-<versionCode>.aab`.
It verifies the signature and selected upload certificate before replacing an
existing output, and rejects debug certificates. Back up your keystore outside Git.
For each subsequent native Play release, increase both `expo.version` and
`expo.android.versionCode` in `app.json`;
the command does not increment it automatically.

Android release builds enable R8 code shrinking, optimization, obfuscation,
and resource shrinking through the tracked Expo build-properties config in
`app.config.js`. Debug builds are unaffected. Keep the release mapping file
(`android/app/build/outputs/mapping/release/mapping.txt`) for diagnosing
obfuscated native stack traces.

Set these in your ignored local `.env` (CI can supply private environment secrets):

- `ANDROID_UPLOAD_KEYSTORE`: defaults to `~/Documents/irtaki-upload.jks`.
- `ANDROID_UPLOAD_KEY_ALIAS`: defaults to `irtaki-upload`.
- `ANDROID_UPLOAD_STORE_PASSWORD`: required; quote it and escape dollar signs as
  `\$` because Expo expands environment variables.
- `ANDROID_UPLOAD_KEY_PASSWORD`: leave blank if it matches the keystore password.

The command never prompts. Missing signing settings fail before prebuild.
Keep passwords private and never use an `EXPO_PUBLIC_` prefix for them.

Signing configuration lives outside the generated native directory so it survives
prebuild. Passwords are excluded from Expo prebuild and command arguments.

## Registration and notification behavior

After login, the app primes for push permission once per installation, requests
the system permission, obtains a native FCM token, and registers it with
`POST /devices`. It re-registers after token updates and on foreground/session
restoration. Permission can be enabled later in OS settings. Auto-initialization
is disabled before login/permission; logout removes the backend registration and
invalidates the native token on a best-effort basis. Account changes are serialized
so a late registration cannot stay attached to the previous account.

FCM notification+data messages display fixed generic Arabic text through the OS
while the app is backgrounded/closed. Foreground messages create one local alert.
Notification taps validate the event/identifier, refresh the authenticated session,
then follow UF §8's existing role/resource destinations. Push data never grants
access or changes a role. Membership removal uses the role returned by the server;
notification data contains only `eventType` and `resourceId`.

Only membership removal (N-08) is active and cannot be muted. Delivery is best effort;
permission denial, OS restrictions, force-stop, or network/provider failures can
prevent display. There is no browser push or in-app notification history.

## Verification before release

- Run `npm run type-check`, `npm run lint`, and `npm test -- --runInBand --watchman=false`.
- Run `npm run check:native-config` to validate the actual Android/iOS config
  plugins with temporary public configuration fixtures; no real credentials or
  generated native projects are needed. CI runs this check too.
- Run `npx expo export --platform web` to check web remains independent of native Firebase.
- Build/install Android and iOS using the actual registered Firebase app files.
- Sign in, allow notifications, and confirm `/devices` registers a native FCM token.
- Trigger an existing notification and verify foreground, background, and cold-start
  display/tap behavior. Check generic lock-screen copy contains no personal data.
- Verify logout, account switching, permission changes, token refresh, and muted
  categories. Check `Sent` in the backend means FCM acceptance, not device display.

Baseline Expo transport/build references in `docs/` require a separate, explicitly
flagged documentation reconciliation; the approved direct-FCM transition is
recorded in the backend README.
