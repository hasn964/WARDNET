# Permission Checker (Android only, read-only)

New "Checker" tab. It lists installed apps, shows which permissions each one has been GRANTED,
flags risky ones, and opens Android's own App-info screen so the user can remove permissions.
It never grants, revokes or edits anything, there is no backend call, and all data stays on the phone.

## Files
- `modules/permission-checker/` local Expo native module (Kotlin) + `index.ts` wrapper
- `plugins/withQueryAllPackages.js` config plugin that adds `QUERY_ALL_PACKAGES` (Android only)
- `src/permissionRisk.ts` risk rules (High / Medium) and the High risk / Check / Normal score
- `src/PermissionChecker.js` home list + app details screen
- `src/i18n.js` keys `nav.checker` and `pc.*` (English and Arabic, RTL-aware layout)
- `eas.json` build profiles, `expo-dev-client` added to `package.json`

## Run it (it does NOT work in Expo Go)
The scanner is native code, so you need a development build:

1. `cd mobile && npm install`
2. `npm install -g eas-cli` then `eas login`
3. `eas build:configure` (first time only; `eas.json` already exists)
4. `npm run build:dev` (same as `eas build --profile development --platform android`)
5. Install the APK from the build page on your Android phone.
6. `npx expo start --dev-client` and open the installed WardNet dev app.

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
- [ ] Tab "Checker" appears; in Expo Go it shows "Development build needed".
- [ ] Scan lists your apps with icons; counts add up to the number scanned.
- [ ] An app with SMS, accessibility or overlay access is HIGH RISK and sorted first.
- [ ] Details screen shows colored permissions with one-line explanations.
- [ ] "Open app settings" opens that app's Android info page; nothing changes by itself.
- [ ] Switch language to Arabic: layout flips and all text is translated.
