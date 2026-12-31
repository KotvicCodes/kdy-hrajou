# Kdy hrajou

An Android app that shows concerts of the bands you follow in Czechia and alerts you to new ones.

## How it works

1. `collector/` reads a few band, club and festival sites once a day and writes `public/data/feed.json`.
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

To add a band, put a parser in `collector/src/bandSites.ts`, list it in `sources.ts` and add a test. First read the site's `robots.txt`,
terms and page footer. Take only names, dates, places and links, never descriptions or images. Do not read a
site that forbids reuse or automated reading. `sources.ts` lists the sites turned down for that reason.

Vypsaná fiXa and Ewa Farna forbid reuse of their own sites, so those are only linked. Their concerts come from
halls and festivals (`collector/src/eventSites.ts`) and from public announcements that a person writes into
`collector/src/noted.ts`. Compare that list with the announcements now and then and update `notedOn`. After
45 days without a check the app shows the list as out of date.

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

## Data and licences

The list holds facts about concerts: who plays, when and where, each with a link to its source. It copies no texts
or pictures. No source grants an open licence for its programme, so the list is not offered under one either. If a
source asks not to be read, remove it from `sources.ts`.

The Sofia Sans Extra Condensed font is under the SIL Open Font License, see `android/licenses/`.
