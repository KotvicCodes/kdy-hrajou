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
  for (const parse of [events.stoun, events.milevsko, events.labut, events.vysocinaFest, events.lazoPlazo, events.bolkaFest]) {
    assert.deepEqual(parse("<html><title>New</title><h2>Hi</h2></html>", page, today), []);
  }
});
