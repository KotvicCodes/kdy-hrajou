# Kdy hrajou

An Android app that shows concerts of the bands you follow in Czechia and alerts you to new ones. The name means
"when are they playing". No accounts, no tracking. The app is in Czech and English.

<p>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/concerts-dark.png"><img src="docs/concerts-light.png" width="280" alt="List of upcoming concerts by month, each with a date, city, time and venue"></picture>
<picture><source media="(prefers-color-scheme: dark)" srcset="docs/bands-dark.png"><img src="docs/bands-light.png" width="280" alt="List of followed bands with the number of their concerts, and other bands to follow"></picture>
</p>

The bands and venues in the pictures are made up.

**Install:** download the APK from [Releases](https://github.com/KotvicCodes/kdy-hrajou/releases/latest) and open it on a
phone with Android 8 or newer. The app does not update itself, so look there for new versions too.

What is interesting inside:

- **There is no server.** A scheduled GitHub run reads the sites of bands, clubs and festivals every morning and saves
  one [list of concerts](public/data/feed.json) in this repository. The app downloads that.
- **Nobody learns whom you follow.** Your phone gets the whole list and picks your bands itself.
- **It knows a band from its cover band.** "Tribute to" and "revival" do not count, and a band named like an ordinary
  word counts only when a title names it by itself ([`text.ts`](collector/src/text.ts)).
- **It asks nicely.** Sites that forbid reuse or automated reading are not read, and
  [`sources.ts`](collector/src/sources.ts) lists them.

## Bands, venues and promoters

This is a hobby project for a group of friends and has no connection to any band, venue or promoter. If you find
it unacceptable that your concerts or your site are used here, or something is wrong, please
[open an issue](https://github.com/KotvicCodes/kdy-hrajou/issues). We will cooperate promptly and correct or remove it.

Projekt nemá s kapelami, kluby ani pořadateli nic společného. Pokud vám vadí, že tu jsou vaše koncerty nebo
že čteme váš web, [napište nám](https://github.com/KotvicCodes/kdy-hrajou/issues). Obratem to vyřešíme.

## How it works

1. `collector/` reads band, club and festival sites once a day and writes `public/data/feed.json`.
2. GitHub serves that file. Like any server it sees the address a phone connects from, but not which bands it follows.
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

The daily run happens on GitHub's servers, and a few sites refuse or ignore visitors from there although they can be
read from elsewhere. The run's log says which and why. Do not work around a refusal, ask the site instead. `npm run collect`
on an ordinary computer refreshes them too.

Bands offered in the app are in `collector/src/bands.ts`. Mark a name that is an ordinary word, or is often played by
cover acts, as `alone`: such a band counts only when a title names it by itself.

To read a band's own site, put a parser in `collector/src/bandSites.ts`, list it in `sources.ts` and add a test. First read the site's `robots.txt`,
terms and page footer. Take only names, dates, places and links, never descriptions or images. Do not read a
site that forbids reuse or automated reading. `sources.ts` lists the sites turned down for that reason.

Vypsaná fiXa and Ewa Farna forbid reuse of their own sites, and the Klondike club refuses automated reading, so
those are only linked. Their concerts come from other halls and festivals (`collector/src/eventSites.ts`) and from public announcements that a person writes into
`collector/src/noted.ts`. Compare that list with the announcements now and then and update `notedOn`. After
45 days without a check the app shows the list as out of date.

## App

Needs JDK 17 and the Android SDK (platform 37.1).

    cd android
    ./gradlew testDebugUnitTest lintDebug assembleRelease -PfeedUrl=https://raw.githubusercontent.com/KotvicCodes/kdy-hrajou/main/public/data/feed.json

Without `feedUrl` the app shows the concerts it was built with and never updates.

Release builds are signed when `android/keystore.properties` exists, with `storeFile`, `storePassword`,
`keyAlias` and `keyPassword`. Back up the key: without it, installed apps cannot be updated.

To try alerts on an emulator, serve `public/` with `python3 -m http.server 8123` and build a debug app
with `-PfeedUrl=http://10.0.2.2:8123/data/feed.json`.

## Publishing

`.github/workflows/collect.yml` updates the list every morning and commits it to `main`. The app reads it straight from
this repository. To move it to Vercel, import the repository there: `vercel.json` publishes `public/` and nothing else.
The address is built into the app, so moving it takes a new APK.

## Data and licences

The list holds facts about concerts: who plays, when and where, each with a link to its source. It copies no texts
or pictures. No source grants an open licence for its programme, so the list is not offered under one either. The
code has no licence for now, so all rights to it are reserved.

The Sofia Sans Extra Condensed font is under the SIL Open Font License, see `android/licenses/`.
