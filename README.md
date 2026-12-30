# Kdy hrajou

An Android app that shows concerts of the bands you follow in Czechia and alerts you to new ones.

## How it works

1. `collector/` reads a few band and club sites once a day and writes `public/data/feed.json`.
2. A static host serves that file. It runs no code and knows no users.
3. The app downloads the whole file, matches it against the followed bands on the phone, and shows
   its own notifications. Nobody else learns who follows what.

Alerts are checked about every 8 hours. Android decides the exact moment, so they are not instant.

## Collector

Needs Node 22 or newer.

    cd collector
    npm ci
    npm test
    npm run collect

A source that fails, or suddenly lists nothing, keeps its previous concerts and is marked in the app.

To add a band, put a parser in `collector/src/bandSites.ts`, list it in `sources.ts` and add a test. First read the site's `robots.txt` and
terms. Take only names, dates, places and links, never descriptions or images. Vypsaná fiXa and Ewa Farna are
linked but not read because their terms forbid reuse without consent.

## App

Needs JDK 17 and the Android SDK (platform 37.1).

    cd android
    ./gradlew testDebugUnitTest lintDebug assembleRelease -PfeedUrl=https://YOUR-PROJECT.vercel.app/data/feed.json

Without `feedUrl` the app shows the concerts it was built with and never updates.

Release builds are signed when `android/keystore.properties` exists, with `storeFile`, `storePassword`,
`keyAlias` and `keyPassword`. Back up the key: without it, installed apps cannot be updated.

To try alerts on an emulator, serve `public/` with `python3 -m http.server 8123` and build a debug app
with `-PfeedUrl=http://10.0.2.2:8123/data/feed.json`.

## Publishing

Put the repository on GitHub and import it to Vercel. `vercel.json` publishes `public/` and nothing
else. `.github/workflows/collect.yml` updates the list every morning. On Vercel's free plan the
repository probably has to be public, because commits by the update job may not deploy from a private one.

## Licences

The Sofia Sans Extra Condensed font is under the SIL Open Font License, see `android/licenses/`.
