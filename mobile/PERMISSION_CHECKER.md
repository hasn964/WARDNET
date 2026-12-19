# Permission Checker (Android only, read-only)

New "Stay Safe" tab (hub with Security Tips and the Permission Checker). It lists installed apps, shows which permissions each one has been GRANTED,
flags risky ones, and opens Android's own App-info screen so the user can remove permissions.
It never grants, revokes or edits anything, there is no backend call, and all data stays on the phone.

## Files
- `modules/permission-checker/` local Expo native module (Kotlin) + `index.ts` wrapper
- `plugins/withQueryAllPackages.js` config plugin that adds `QUERY_ALL_PACKAGES` (Android only)
- `src/permissionRisk.ts` risk rules (High / Medium) and the High risk / Check / Normal score
- `src/StaySafe/PermissionChecker.js` home list + app details screen
- `src/StaySafe/` hub (`index.js`, `StaySafeHub.js`), `SecurityTips.js`, `tipsData.js`
- `src/i18n.js` keys `nav.staysafe`, `ss.*`, `tips.*` and `pc.*` (English and Arabic, RTL-aware layout)
- `eas.json` build profiles (`expo-dev-client` is added only when you make a dev build)

## Run it (it does NOT work in Expo Go)
The scanner is native code, so you need a development build:

1. `cd mobile && npm install && npx expo install expo-dev-client` (the package is NOT installed by default, so that the normal `npm start` QR keeps opening in Expo Go on both Android and iOS)
2. `npm install -g eas-cli` then `eas login`
3. `eas build:configure` (first time only; `eas.json` already exists)
4. `npm run build:dev` (same as `eas build --profile development --platform android`)
5. Install the APK from the build page on your Android phone.
6. `npm run start:dev` and open the installed WardNet dev app.

After testing, you can `npm uninstall expo-dev-client` to go back to the Expo Go QR.

Local alternative (Android Studio + SDK installed): `npx expo run:android`.
In Expo Go, on iOS and on web the tab shows an explanatory message instead of crashing.

## Google Play: QUERY_ALL_PACKAGES declaration
Play restricts this permission. In Play Console go to Policy > App content > "Sensitive app
permissions" (All apps visibility / `QUERY_ALL_PACKAGES`) and declare:

- Core purpose: a device security tool that audits the permissions of every installed app so the
  user can find and remove dangerous access (SMS, accessibility, overlay, device admin, ...).
- Why a narrower option is not enough: `<queries>` entries or the launcher intent only show a fixed
  subset of apps. A security audit has to cover every app, including ones the user forgot about.
- Data handling: the scan is read-only, runs on the device, and nothing is uploaded or shared.
- Add a short screen recording of the Checker tab as evidence.

Google may reject the declaration if the main purpose of the app is not device security.

## Known limits
- Android 11+ needs `QUERY_ALL_PACKAGES` (added by the plugin) to see every app.
- Built-in system apps are skipped; system apps that were updated (for example Chrome) are listed.
- Some manufacturer builds hide AppOps or notification-listener data; those items may be missing.

## Test checklist on a phone
- [ ] Tab "Stay Safe" appears with two cards; Permissions Checker opens the scan; in Expo Go it shows "Development build needed".
- [ ] Scan lists your apps with icons; counts add up to the number scanned.
- [ ] An app with SMS, accessibility or overlay access is HIGH RISK and sorted first.
- [ ] Details screen shows colored permissions with one-line explanations.
- [ ] "Open app settings" opens that app's Android info page; nothing changes by itself.
- [ ] Switch language to Arabic: layout flips and all text is translated.
