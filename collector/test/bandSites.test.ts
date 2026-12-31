import assert from "node:assert/strict";
import { test } from "node:test";
import * as site from "../src/bandSites.ts";
import { unshout } from "../src/text.ts";

const page = "https://band.cz/koncerty";

test("shouted city names are calmed, others untouched", () => {
  assert.equal(unshout("ÚSTÍ NAD LABEM"), "Ústí nad Labem");
  assert.equal(unshout("FRÝDEK-MÍSTEK"), "Frýdek-Místek");
  assert.equal(unshout("Pec pod Sněžkou"), "Pec pod Sněžkou");
});

test("chinaski", () => {
  const f = (t: string) => `<div class="jet-listing-dynamic-field__content">${t}</div>`;
  const row = `<div class="e-con-inner"><div class="e-child">${f("20/3/2027")}</div><div class="e-child"><div class="e-con-inner">${f("KRNOV")}
    <div class="koncert-misto">${f("Kofola Music Club")}</div></div></div><a href="https://klub.cz/1">WEB</a></div>`;
  assert.deepEqual(site.chinaski(row, page), [{ date: "2027-03-20", title: "Chinaski", city: "Krnov", venue: "Kofola Music Club", url: "https://klub.cz/1" }]);
});

test("divokejbill: the city comes last", () => {
  const row = `<div class="bg-white"><div><span><i class="fa-calendar-days"></i> 21.05.2027</span><span><i class="fa-clock"></i> 14:00</span></div>
    <div><i class="fa-location-dot"></i> Výstaviště 67, Praha</div><div><i class="fa-star"></i> Rock in Praha</div>
    <a href="https://maps.cz"><i class="fa-location-dot"></i></a><a href="https://t.cz/1"><i class="fa-ticket"></i></a></div>`;
  assert.deepEqual(site.divokejBill(row, page), [{
    date: "2027-05-21", time: "14:00", title: "Rock in Praha", city: "Praha", venue: "Výstaviště 67", url: page, tickets: "https://t.cz/1",
  }]);
});

test("dymytry: unpadded dates, festival names and a missing place", () => {
  const ld = (o: object) => `<script type="application/ld+json">${JSON.stringify({ "@type": "Event", ...o })}</script>`;
  const shows = site.dymytry(
    ld({ name: "Dymytry a Arakain", startDate: "2027-2-5T20:00+1:00", location: [{ name: "Cheb, Hala" }] })
    + ld({ name: "ROCK IN Loket", startDate: "2027-6-26" }) + ld({ name: "Nowhere", startDate: "2027-6-27" }), page);
  assert.deepEqual(shows.map((s) => [s.date, s.time, s.city, s.venue]), [
    ["2027-02-05", "20:00", "Cheb", "Hala"], ["2027-06-26", undefined, "Loket", "Rock in"],
  ]);
});

test("horkyzeslize and inekafe", () => {
  const hs = site.horkyzeSlize(`<div class="concert-item-desktop"><h3>13.03.2027</h3><h3>Kulturní dům, ÚSTÍ NAD ORLICÍ (CZ)</h3><h3>Route 52</h3><a href="https://x.cz/1">k</a></div>`, page)[0];
  assert.deepEqual([hs?.date, hs?.city, hs?.venue, hs?.tickets], ["2027-03-13", "Ústí nad Orlicí", "Kulturní dům", "https://x.cz/1"]);
  const ik = site.ineKafe(`<table><tr><td><b>leden 2027</b></td></tr><tr><td><b>04.02.2027</b><br>štvrtok</td><td>20:00</td><td>SK - BRATISLAVA - VYPREDANÉ!</td><td>Tour</td><td><a href="/k1">detail</a></td></tr></table>`, page);
  assert.deepEqual(ik.map((s) => [s.date, s.time, s.city, s.url]), [["2027-02-04", "20:00", "Bratislava", "https://band.cz/k1"]]);
});

test("krystof: ranges start on the first day", () => {
  const row = (d: string, p: string) => `<tr><td data-label="Datum"> ${d} </td><td data-label="Akce">Akce</td><td data-label="Místo">${p}</td><td><a href="#">Vyprodáno</a></td></tr>`;
  const shows = site.krystof(`<table>${row("29.5.2027", "Praha O2 Arena")}${row("6.8. - 8.8.2027", "Vinařství U Kapličky")}</table>`, page);
  assert.deepEqual(shows.map((s) => [s.date, s.city, s.venue, s.tickets]), [
    ["2027-05-29", "Praha", "O2 Arena", undefined], ["2027-08-06", "Vinařství U Kapličky", "Akce", undefined],
  ]);
});

test("stozvirat, tatabojs and tomasklus", () => {
  const sz = site.stoZvirat(`<article><div class="gigs-date">12.02.2027<br>21:00</div><div class="gigs-place">Kladno<br><p>Black Road Cafe</p></div><a href="https://f.cz">FACEBOOK</a><a href="https://t.cz">VSTUPENKY</a></article>`, page)[0];
  assert.deepEqual([sz?.date, sz?.time, sz?.city, sz?.venue, sz?.tickets], ["2027-02-12", "21:00", "Kladno", "Black Road Cafe", "https://t.cz/"]);
  const tb = site.tataBojs(`<div class="modal-koncerty__koncert-wrapper"><h3>13.03.2027</h3><h3>Pec p/Sněžkou</h3><h3>Klondike</h3><a class="button" href="https://t.cz/?fbclid=x">l</a></div>`, page)[0];
  assert.deepEqual([tb?.city, tb?.tickets], ["Pec pod Sněžkou", "https://t.cz/"]);
  const tk = site.tomasKlus(`<div class="blog-tile"><div class="blog-title"><a href="/r1">RACEK TOUR</a></div><div class="blog-date">16.03.2027</div><div class="blog-uchar3">Náchod</div></div>`, page)[0];
  assert.deepEqual([tk?.date, tk?.city, tk?.url], ["2027-03-16", "Náchod", "https://band.cz/r1"]);
});

test("trisestry, udg and wohnout", () => {
  const ts = site.triSestry(`<div id="m-koncert-pec-2027-02-06"><i>19:00</i><strong>Pec pod Sněžkou</strong><span>PEC POD SNĚŽKOU , KLONDIKE</span><a href="/vstupenky/pec">Koupit</a></div>`, page)[0];
  assert.deepEqual([ts?.date, ts?.time, ts?.city, ts?.venue, ts?.tickets], ["2027-02-06", "19:00", "Pec pod Sněžkou", "KLONDIKE", "https://band.cz/vstupenky/pec"]);
  const u = site.udg(`<script type="application/ld+json">[{"@type":"MusicEvent","name":"UDG & POETIKA","startDate":"2027-04-02","location":{"name":"UDG & POETIKA / Litomyšl / MC Kotelna"}},{"@type":"MusicEvent","name":"UDG","startDate":"2027-02-12","location":{"name":"Jablonec nad Nisou, Jizerská 50"}}]</script>`, page);
  assert.deepEqual(u.map((s) => [s.city, s.venue]), [["Litomyšl", "MC Kotelna"], ["Jablonec nad Nisou", "Jizerská 50"]]);
  const w = site.wohnout(`<div class="one-data"><span class="date-text">Datum</span><span class="name-text">Místo</span></div><div class="one-data"><span class="date-text">2.4.2027</span><span class="name-text">Kladno - Black Road Cafe</span><span class="note-text">+ Vypsaná fiXa</span></div>`, page);
  assert.deepEqual(w.map((s) => [s.date, s.title, s.city, s.venue]), [["2027-04-02", "Wohnout + Vypsaná fiXa", "Kladno", "Black Road Cafe"]]);
});
