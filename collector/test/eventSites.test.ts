import assert from "node:assert/strict";
import { test } from "node:test";
import * as events from "../src/eventSites.ts";

const page = "https://hall.cz/program";
const today = "2026-12-30";

test("stoun: folded lines, UTC to local time, only confirmed concerts", () => {
  const event = (start: string, summary: string, status = "CONFIRMED", categories = "Koncert,Rock") =>
    `BEGIN:VEVENT\r\nDTSTART:${start}\r\nSUMMARY:${summary}\r\nDESCRIPTION:SUMMARY:x\r\nURL:https://www.stoun.cz/akce/a\r\n -b\r\nSTATUS:${status}\r\nCATEGORIES:${categories}\r\nEND:VEVENT\r\n`;
  const shows = events.stoun("BEGIN:VCALENDAR\r\n" + event("20270409T190000Z", "Vypsaná\r\n  fiXa\\, host") + event("20270123T230000Z", "Winter")
    + event("20270410T190000Z", "Off", "CANCELLED") + event("20270411T190000Z", "Fest", "CONFIRMED", "Festival"), page);
  assert.deepEqual(shows, [
    { date: "2027-04-09", time: "21:00", title: "Vypsaná fiXa, host", city: "Frýdek-Místek", venue: "Stoun", url: "https://www.stoun.cz/akce/a-b" },
    { date: "2027-01-24", time: "00:00", title: "Winter", city: "Frýdek-Místek", venue: "Stoun", url: "https://www.stoun.cz/akce/a-b" },
  ]);
});

test("milevsko: only concerts, at the published local time", () => {
  const item = (category: string) => `<item><title>Vypsaná Fixa: Ideál tour 2027</title><link>https://www.milevskem.cz/akce/f</link>
    <pubDate>Fri, 16 Apr 2027 20:00:00 +0200</pubDate><description>&lt;p&gt;16. 4. 2027 20:00&lt;/p&gt;&lt;p&gt;Dům kultury Milevsko&lt;/p&gt;</description><category>${category}</category></item>`;
  assert.deepEqual(events.milevsko(`<rss><channel>${item("Koncert")}${item("Kino")}</channel></rss>`, page), [
    { date: "2027-04-16", time: "20:00", title: "Vypsaná Fixa: Ideál tour 2027", city: "Milevsko", venue: "Dům kultury Milevsko", url: "https://www.milevskem.cz/akce/f" },
  ]);
});

test("labut: the year follows from the weekday, and an old listing is dropped", () => {
  const tile = (day: string, name: string, kind = "koncerty") => `<div class="d-flex js-programTile ${kind}"><div class="program-textWrap"><p>${day}</p><p>${name}</p></div>
    <div class="program-textWrapTwo"><p>20:00</p></div><h2><a href="/program/f">Vypsaná Fixa</a></h2></div>`;
  const shows = events.labut(tile("19. 02.", "Pátek") + tile("20. 02.", "Pátek") + tile("19. 02.", "Pátek", "divadlo"), page, today);
  assert.deepEqual(shows, [{ date: "2027-02-19", time: "20:00", title: "Vypsaná Fixa", city: "Říčany", venue: "KC Labuť", url: "https://hall.cz/program/f" }]);
});

test("vysocina: artists without a day are left out", () => {
  const card = (day: string, name: string) => `<article class="lineup-artist-card"><a href="/x">01</a><p>${day}ČAS BUDE UPŘESNĚN</p><h2><a href="/interpreti/x">${name}</a></h2></article>`;
  const shows = events.vysocinaFest(card("Čtvrtek 8. 7. · <!-- -->", "Ewa Farna") + card("", "Calin"), page, today);
  assert.deepEqual(shows, [{ date: "2027-07-08", title: "Ewa Farna", city: "Jihlava", venue: "Vysočina Fest", url: "https://hall.cz/interpreti/x" }]);
});

test("lazo plazo: days come from the page title", () => {
  const shows = events.lazoPlazo(`<title>Program | 11. a 12. června 2027 | Otrokovice</title><div class="kapela filter patek 2days"><h2>Ewa Farna</h2></div>
    <div class="kapela filter sobota 2days"><h2>Vypsaná fiXa</h2></div><div class="kapela filter 2days"><h2>Someone</h2></div>`, page);
  assert.deepEqual(shows.map((s) => [s.date, s.title]), [["2027-06-11", "Ewa Farna"], ["2027-06-12", "Vypsaná fiXa"]]);
});

test("bolka fest: repeated headings count once, headings outside a day are ignored", () => {
  const day = (name: string, bands: string) => `<div class="uk-h3">(${name})</div><div class="uk-h3">(${name})</div><h2>${bands}</h2><h2>${bands}</h2>`;
  const shows = events.bolkaFest(`<h1>BOLKA FEST</h1><h1>28.-29.5.2027</h1><h2>2x stage<br>stan</h2>${day("pátek", "wohnout<br>Ewa Farna")}${day("sobota", "DOGA<br>CITRON")}<h2>* PŘEDPRODEJ *</h2><h2>1 den<br>990</h2>`, page);
  assert.deepEqual(shows.map((s) => [s.date, s.title]), [["2027-05-28", "wohnout"], ["2027-05-28", "Ewa Farna"], ["2027-05-29", "DOGA"], ["2027-05-29", "CITRON"]]);
});

test("a redesigned page yields nothing instead of failing", () => {
  for (const [name, parse] of Object.entries(events)) {
    assert.deepEqual(parse("<html><title>New</title><h2>Hi</h2></html>", page, today), [], name);
  }
});

const found = (parse: (html: string, page: string, today: string) => { date: string; title: string; venue: string; time?: string }[], html: string) =>
  parse(html, page, today).map((s) => [s.date, s.title, s.venue, s.time]);

test("halls", () => {
  assert.deepEqual(events.fource(`<article><a href="/e/1"><time datetime="2027-02-05T00:00"></time><h3>Hollywood Undead</h3><p>x</p><p>O2 universum, Praha</p></a></article><article><time datetime="2027-02-06"></time><h3>No place</h3><p>TBA</p></article>`, page), [
    { date: "2027-02-05", title: "Hollywood Undead", city: "Praha", venue: "O2 universum", url: "https://hall.cz/e/1" }]);
  // 18:00 UTC in summer is 20:00 in Prague.
  assert.deepEqual(found(events.lucernaMusicBar, `<a class="program-item" data-timestamp="${Date.UTC(2027, 5, 1, 18) / 1000}" href="/a"><p>Mig 21</p></a>`), [["2027-06-01", "Mig 21", "Lucerna Music Bar", "20:00"]]);
  const rock = (type: string) => `<a class="list-item" href="/a"><span class="date">5. 2. 2027 | 19:30</span><span class="type">${type}</span><h2>Houba</h2></a>`;
  assert.deepEqual(found(events.rockCafe, rock("Hudba") + rock("Divadlo")), [["2027-02-05", "Houba", "Rock Café", "19:30"]]);
  assert.deepEqual(found(events.sono, `<div class="event-future"><div class="event-item"><span class="date">14. 4. 2027</span><h2>Mňága a Žďorp</h2></div></div><div class="event-item"><span class="date">1. 4. 2027</span><h2>Past</h2></div>`), [["2027-04-14", "Mňága a Žďorp", "Sono", undefined]]);
  assert.deepEqual(found(events.fleda, `<ul><li><time datetime="2027-02-11 20:00"></time><h3><a href="/v">Vltava</a></h3></li></ul>`), [["2027-02-11", "Vltava", "Fléda", "20:00"]]);
  assert.deepEqual(found(events.melodka, `<div class="panel"><a href="/program/akce/05-03-2027-insania">Insania</a></div>`), [["2027-03-05", "Insania", "Melodka", undefined]]);
  assert.deepEqual(found(events.serikovka, `<a class="mod-articles-link" href="/a">13.2.2027 / Michal Horák & Poletíme?</a>`), [["2027-02-13", "Michal Horák & Poletíme?", "Šeříkovka", undefined]]);
  assert.deepEqual(found(events.buenaVista, `<div><h2 class="nadpis">Totální nasazení</h2><h4 class="podnadpis">20. 2. 2027</h4></div>`), [["2027-02-20", "Totální nasazení", "Buena Vista Club", undefined]]);
  assert.deepEqual(found(events.akropolis, `<div id="2027-03-13"><a href="?event_id=5"><span class="banner_popup_title">Mucha</span></a></div>`), [["2027-03-13", "Mucha", "Palác Akropolis", undefined]]);
  assert.deepEqual(found(events.malostranskaBeseda, `<div class="border-after"><div class="text-uppercase"><b>pá</b> 5. 2. 2027 20:30</div><h4>Vltava</h4></div><div class="border-after"><div class="text-uppercase"><b>so</b> 6. 2. 2027</div><h4>Klub zadán</h4></div>`), [["2027-02-05", "Vltava", "Malostranská beseda", "20:30"]]);
});

test("modra vopice: cancelled concerts are skipped", () => {
  const event = (status: string) => `<div class="eventon_list_event"><div class="evo_event_schema"><a href="https://v.cz/1"></a><meta itemprop="startDate" content="2027-2-5T19:00+1:00"><meta itemprop="eventStatus" content="https://schema.org/${status}"></div><span class="evcal_event_title">Doga</span></div>`;
  assert.deepEqual(found(events.modraVopice, event("EventScheduled") + event("EventCancelled")), [["2027-02-05", "Doga", "Modrá Vopice", "19:00"]]);
});

test("festivals", () => {
  assert.deepEqual(found(events.rockForPeople, `<a class="card--lineup" href="/a"><h3>Muse<sup>UK</sup></h3><div class="card__hidden">Pátek 4. 6.</div></a><a class="card--lineup"><h3>Old</h3><div class="card__hidden">Pondělí 4. 6.</div></a>`), [["2027-06-04", "Muse", "Rock for People", undefined]]);
  assert.deepEqual(found(events.beatsForLove, `<div class="interpreti-den"><span class="date">2. 7. 2027</span><h3>Calin (CZ)</h3></div>`), [["2027-07-02", "Calin", "Beats for Love", undefined]]);
  assert.deepEqual(found(events.jamRock, `<div class="artist-grid"><article><time datetime="2027-07-02"></time><h3>Harlej</h3></article><article><h3>Someday</h3></article></div>`), [["2027-07-02", "Harlej", "JamRock", undefined]]);
  assert.deepEqual(found(events.votvirak, `<div class="hero-date"><time datetime="2027-07-31"></time></div><ul class="hero-artists"><li>Renne Dang</li></ul>`), [["2027-07-31", "Renne Dang", "Votvírák Warm Up", undefined]]);
  assert.deepEqual(found(events.mightySounds, `<p>25. – 27. 6. 2027</p><article class="band"><h2>Madball</h2></article>`), [["2027-06-25", "Madball", "Mighty Sounds, 25. až 27. 6., den ještě není známý", undefined]]);
  assert.deepEqual(found(events.brutalAssault, `<a href="/band/emperor">Emperor</a>`), [["2027-08-04", "Emperor", "Brutal Assault, 4. až 7. 8., den ještě není známý", undefined]]);
});
