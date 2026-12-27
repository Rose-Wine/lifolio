# Lifolio for Android

This Android 14+ test app bundles the React client in a WebView and sends API requests to https://lifolio.onrender.com. Browser and APK installations have separate cookies and offline storage. Sign in online once. Enable trusted-device offline access separately if desired.

## Build on Windows

Install the client dependencies with `npm.cmd --prefix client ci`. Run `.\android\build.ps1` in PowerShell from the repository root. For other installations, pass `-Sdk` and `-Jdk` with the paths to Android SDK (platform 35, build tools 35.0.0) and JDK 17.

Transfer only `android/build/Lifolio.apk`. The local signing key and password in the ignored build folder are private. Keep both for future updates. Use a separate release signing setup for store distribution. Web deployments do not replace the bundled client.

## Device test

1. Sign in and open My Day → Steps. Decline access and verify manual entry still works.
2. Enable automatic steps and grant Health Connect read permission. Tap Done. Check the device's Health Connect totals. Android 14+ with [SDK extension 20 or newer](https://developer.android.com/health-and-fitness/health-connect/features/steps) supports built-in counting. Earlier extensions require a connected tracker.
3. Carry the phone for a walk with the screen locked and Lifolio dismissed. After Health Connect updates, reopen and unlock Lifolio. Compare My Day, diary and reports with Health Connect. Sync twice and check that the total stays the same.
4. Edit the daily total manually. Sync again and confirm the manual value wins. Stop imports before removing an entry to keep it from returning.
5. Verify Stop imports, permission revocation, offline catch-up and a second account with imports disabled.

Only daily totals are read. Lifolio checks on unlock, resume and every five minutes while visible. Imports start on the connection date and catch up the last 28 local calendar days. Counts and the import marker use existing journal encryption. Dates and record types remain visible to the server.
