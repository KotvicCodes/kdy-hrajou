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
  assert.deepEqual(u.map((s) => [s.title, s.city, s.venue]), [["UDG & POETIKA", "Litomyšl", "MC Kotelna"], ["UDG", "Jablonec nad Nisou", "Jizerská 50"]]);
  const w = site.wohnout(`<div class="one-data"><span class="date-text">Datum</span><span class="name-text">Místo</span></div><div class="one-data"><span class="date-text">2.4.2027</span><span class="name-text">Kladno - Black Road Cafe</span><span class="note-text">+ Vypsaná fiXa</span></div>`, page);
  assert.deepEqual(w.map((s) => [s.date, s.title, s.city, s.venue]), [["2027-04-02", "Wohnout + Vypsaná fiXa", "Kladno", "Black Road Cafe"]]);
});

/** Date, city, venue and time of the shows a parser finds. */
const found = (parse: (html: string, page: string) => { date: string; city: string; venue: string; time?: string }[], html: string) =>
  parse(html, page).map((s) => [s.date, s.city, s.venue, s.time]);
const table = (...lines: string[][]) => `<table>${lines.map((cells) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}</table>`;

test("sites with a plain table", () => {
  assert.deepEqual(found(site.buty, table(["Datum", "Město"], ["5.2.2027", "Brno", "Fléda", "20:00"])), [["2027-02-05", "Brno", "Fléda", "20:00"]]);
  assert.deepEqual(found(site.krucipusk, table(["6.2.27", "Písek - CZ", "Divadlo"], ["7. 2. 2027", "Tábor", "Klub"])), [
    ["2027-02-06", "Písek", "Divadlo", undefined], ["2027-02-07", "Tábor", "Klub", undefined]]);
  assert.deepEqual(found(site.uzJsmeDoma, table(["5.3.2027", "19:30", "Teplice", "Knak"])), [["2027-03-05", "Teplice", "Knak", "19:30"]]);
  assert.deepEqual(found(site.znouzectnost, table(["3.4.2027", "Boskovice", "fest - a long joke"], ["21.5.2027", "rezervovaný termín", ""])), [["2027-04-03", "Boskovice", "fest", undefined]]);
});

test("benjaming: weekends off are not concerts", () => {
  const row = (text: string) => `<div class="listbox koncert"><div class="title">${text}</div></div>`;
  assert.deepEqual(found(site.benjaming, row("28.8.2027 | Peklo - Hospoda (DE) | start 20:00 | Pivní fest") + row("4.9.2027 | Doma | Nehrajem!")), [
    ["2027-08-28", "Peklo", "Hospoda (DE), Pivní fest", "20:00"]]);
});

test("dates written in words", () => {
  assert.deepEqual(found(site.davidKoller, `<ul><li><div class="number number__date">26. březen<br>2027</div><h2>David Koller / Rock Café / Praha</h2></li></ul>`), [["2027-03-26", "Praha", "Rock Café", undefined]]);
  assert.deepEqual(found(site.pragoUnion, `<h2>20. února 2027</h2><p>BRNO, Kabinet MÚZ; Prago Union + host <a href="/x">více</a></p><h2>Jindy</h2>`), [["2027-02-20", "Brno", "Kabinet MÚZ", undefined]]);
  assert.deepEqual(found(site.insania, `<table class="calend"><tr><td class="date"><span class="day">5</span><span class="month">BŘEZEN</span> 027</td><td class="location">Brno - Melodka</td></tr></table>`), [["2027-03-05", "Brno", "Melodka", undefined]]);
  assert.deepEqual(found(site.lenkaFilipova, `<div class="event"><div class="event-day"><span class="day">7.</span><span class="mon">Kvě</span><span class="year">2027</span></div><div class="time">19:00</div><div class="description">Zlín - Kongresové centrum</div></div>`), [["2027-05-07", "Zlín", "Kongresové centrum", "19:00"]]);
});

test("sites with marked up lists", () => {
  assert.deepEqual(found(site.argema, `<div class="koncert"><div class="datum">28.05.2027</div><div class="cas">21:00</div><div class="mesto">Mladá Boleslav</div><div class="misto">Bolka</div></div>`), [["2027-05-28", "Mladá Boleslav", "Bolka", "21:00"]]);
  assert.deepEqual(found(site.desmod, `<div class="dm-event"><time datetime="2027-04-01"></time><div class="dm-city">Nitra</div><div class="dm-venue">Hala</div></div>`), [["2027-04-01", "Nitra", "Hala", undefined]]);
  const theme = `<div class="entry-event"><span class="start-date" content="2027-06-12T00:00"></span><span class="location">Písek</span><span class="venue">Kino - sál</span></div>`;
  assert.deepEqual(found(site.harlej, theme), [["2027-06-12", "Písek", "Kino", undefined]]);
  assert.equal(site.cechomor(theme, page)[0]?.title, "Čechomor");
  assert.deepEqual(found(site.jelen, `<div class="koncert"><p>13.8.2027</p><div class="koncert_center">Třebívlice <span>Hudba na vinicích</span></div></div>`), [["2027-08-13", "Třebívlice", "Hudba na vinicích", undefined]]);
  assert.deepEqual(found(site.marekZtraceny, `<div class="akce-item"><div class="date">9. 7. 2027</div><div class="akce-cas">20:00</div><div class="akce-misto">Jihlava</div><div class="akce-place-wrapper">Letní kino</div></div>`), [["2027-07-09", "Jihlava", "Letní kino", "20:00"]]);
  assert.deepEqual(found(site.nohavica, `<div class="et_pb_row"><h4>8.3.2027</h4><h4>Opava, Divadlo</h4><p>v 19.00 hodin</p></div>`), [["2027-03-08", "Opava", "Divadlo", "19:00"]]);
  assert.deepEqual(found(site.plihal, `<div class="event"><div class="event_date">9.3.2027</div><div class="event_time">19.30</div><div class="event_title">Olomouc</div><div class="event_location">Klub</div></div>`), [["2027-03-09", "Olomouc", "Klub", "19:30"]]);
  assert.deepEqual(found(site.pokac, `<div class="jfmrow"><div class="col-33">10.3.2027</div><div class="col-33">Brno</div><div class="col-33">Sono</div></div>`), [["2027-03-10", "Brno", "Sono", undefined]]);
  assert.deepEqual(found(site.zakazanyOvoce, `<article class="show"><time datetime="2027-04-24"></time><h3>Plzeň</h3><div class="show-location"><p>KD Šeříkovka · 20:00</p></div></article>`), [["2027-04-24", "Plzeň", "KD Šeříkovka", "20:00"]]);
});

test("smolik: cancelled concerts and broken data are skipped", () => {
  const event = (city: string, status = "EventScheduled") => ({ startDate: "2027-02-10T19:00:00+01:00", eventStatus: `https://schema.org/${status}`, location: { name: "KD", address: { addressLocality: city } } });
  const html = `<script type="application/ld+json">{x</script><script type="application/ld+json">${JSON.stringify({ "@graph": [event("Tachov"), event("Cheb", "EventCancelled"), {}] })}</script>`;
  assert.deepEqual(found(site.jakubSmolik, html), [["2027-02-10", "Tachov", "KD", "19:00"]]);
});

test("a redesigned page yields nothing instead of failing", () => {
  for (const [name, parse] of Object.entries(site)) {
    assert.deepEqual(parse("<html><title>New</title><h2>Hi</h2><table><tr><td>a</td></tr></table></html>", page), [], name);
  }
});
