# MewTV app (Android + iOS)

Expo / React Native app with the same black-and-white UI as the MewTV website.
All data comes from the MewTV Next.js server (`frontend`), so the app always
matches the website (same caching, banners, logos and player).

## Screens
- **Home**: hero carousel, Trending (ranked), Discover tabs, Top-5 showcase, all website rows, genres
- **Search**: live search + quick genre chips
- **Detail**: backdrop, logo, badges, synopsis, season tabs, episode rail, cast, similar
- **Watch**: MegaUp / Anixo player, SUB / DUB, prev/next, episode list (rotate the phone for fullscreen)
- **Update popup**: when the phone comes online it reads `/app/version.json` from the server

## Run while developing
1. Start the website: `npm --prefix ../frontend run dev` (port 3000)
2. In `.env`, set `EXPO_PUBLIC_API_URL` to your PC's LAN IP, e.g. `http://192.168.1.4:3000`
3. `npx expo start`, then scan the QR code with **Expo Go** (phone on the same Wi-Fi)
   - `npx expo start --web` opens a browser preview

## Build the APK
1. The `preview` and `production` profiles in `eas.json` already point `EXPO_PUBLIC_API_URL` at `https://mewtv.cc` (Android release builds block plain http). The live site hands out images from `https://mewtv.cc/cdn/…` and episode stills straight from TMDB, so the app shares one connection with the API and skips the CDN redirect
2. `npm i -g eas-cli`, then `eas login`
3. `eas build -p android --profile production`, which produces an `.apk` you can download
4. Put it at `frontend/public/app/mewtv-<version>.apk` (or on any CDN)

## Ship an update
1. Bump `version` in `app.json` (e.g. `1.0.1`) and `android.versionCode` (+1)
2. Build the APK again and upload it
3. Edit `frontend/public/app/version.json`:
   ```json
   { "latest": "1.0.1", "minRequired": "1.0.0", "message": "Naye features", "androidUrl": "/app/mewtv-1.0.1.apk", "iosUrl": "" }
   ```
   Every installed app shows **Update now** the next time it goes online.
   Set `minRequired` to the new version to force the update (no "Later" button).

## iOS
iOS does not install APKs. Without the App Store the options are TestFlight
(needs an Apple Developer account), Ad Hoc builds (`eas build -p ios --profile preview`,
registered devices only) or AltStore / sideloading. For iOS, put that link in `iosUrl`.

## Icons
Icons and splash are generated from the website favicon (cat-ear TV + play). To change the logo, edit
the glyph in `scripts/make-icons.js` and run `node scripts/make-icons.js` to re-render `icon.png`, `android-icon-*.png`, `splash-icon.png` and `favicon.png`.

## Sign-in

The profile icon opens a sign-in screen with AniList, Google and "Continue as guest". Nothing has to be set up in this
project: the app opens `https://mewtv.cc/api/auth/app/start`, and the website (which has the AniList and Google clients)
sends the browser back to `mewtv://auth`, or to `exp://<your-ip>:<port>/--/auth` in Expo Go. The website needs its
`/api/auth/app/*` routes deployed; until then the app says sign-in isn't switched on.

- **AniList**: anime and manga lists sync straight between the phone and AniList.
- **Google**: a MewTV account. Anime list and anime history sync with mewtv.cc; manga stays on the phone.
- **Guest**: everything stays on the phone.

Movies, series and downloads are never sent anywhere. Removing a synced title in the app also removes it from the
account. Tokens are kept in the phone's keychain/keystore (`expo-secure-store`).
