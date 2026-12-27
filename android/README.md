# Lifolio for Android

This Android 14+ test app bundles the React client in a WebView and sends API requests to https://lifolio.onrender.com. Browser and APK installations have separate cookies and offline storage. Sign in online once. Enable trusted-device offline access separately if desired.

## Build on Windows

Install the client dependencies with `npm.cmd --prefix client ci`. Run `.\android\build.ps1` in PowerShell from the repository root. For other installations, pass `-Sdk` and `-Jdk` with the paths to Android SDK (platform 35, build tools 35.0.0) and JDK 17.

Transfer only `android/build/Lifolio.apk`. The local signing key and password in the ignored build folder are private. Keep both for future updates. Never commit them or attach them to a release. A different key cannot update existing installations.

## Android updates

Install version 0.2 or later once over version 0.1. The original app has no updater. Save or sync pending journal entries first. Do not uninstall or clear data.

The GitHub Actions workflow uses two repository secrets. Set `LIFOLIO_KEYSTORE_BASE64` to the base64 encoding of the existing keystore and `LIFOLIO_KEYSTORE_PASSWORD` to its password. Restrict write access to trusted maintainers and review changes to workflows and build scripts. Anyone able to modify signing jobs could use the signing credentials.

On pushes to main touching the client, Android app or workflow, Actions tests and builds the client, then signs the APK and update metadata in a separate job. The two published files are `Lifolio.apk` and `update.txt` on the rolling `android-updates` prerelease. Manual runs on main also publish. To publish a named Android release, use a non-prerelease GitHub release tagged `android-v*` at the current main commit. The workflow also attaches the two files to that release. Keep the rolling prerelease editable.

* For UI changes, keep the manifest version unchanged. Android checks the channel on launch and when returning to the app, at most once every 15 minutes per activity. New packages download in the background. Only web assets load on the next fresh start, so an open editor is never reloaded. No journal data is sent to GitHub.
* For native changes, increase both versionCode and versionName in AndroidManifest.xml before merging. Users see a download prompt and confirm installation in Android. Keep the workflow run number increasing across releases. To revert a bad update, publish the corrected code in a newer run.
* Metadata is signed with the APK signing key and binds the native version, workflow run number and SHA-256 digest. The app checks the installed certificate, rejects incompatible or older revisions, validates downloads before activation and keeps the built-in UI for offline fallback. A new UI that fails to signal startup falls back on the following fresh start.

To test on a device, install an older updater-enabled APK, publish a visible UI change, open online to download, then close and relaunch offline. Verify the new UI appears and existing journal data remains. Increase the native version in a subsequent release and check Later, Download update and the Android install confirmation.

## Device test

1. Sign in and open My Day → Steps. Decline access and verify manual entry still works.
2. Enable automatic steps and grant Health Connect read permission. Tap Done. Check the device's Health Connect totals. Android 14+ with [SDK extension 20 or newer](https://developer.android.com/health-and-fitness/health-connect/features/steps) supports built-in counting. Earlier extensions require a connected tracker.
3. Carry the phone for a walk with the screen locked and Lifolio dismissed. After Health Connect updates, reopen and unlock Lifolio. Compare My Day, diary and reports with Health Connect. Sync twice and check that the total stays the same.
4. Edit the daily total manually. Sync again and confirm the manual value wins. Stop imports before removing an entry to keep it from returning.
5. Verify Stop imports, permission revocation, offline catch-up and a second account with imports disabled.

Only daily totals are read. Lifolio checks on unlock, resume and every five minutes while visible. Imports start on the connection date and catch up the last 28 local calendar days. Counts and the import marker use existing journal encryption. Dates and record types remain visible to the server.
