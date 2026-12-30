import assert from "node:assert/strict";
import { test } from "node:test";
import { sources } from "../src/sources.ts";

function parse(id: string, html: string) {
  const source = sources.find((s) => s.id === id)!;
  return source.parse(html, source.url, "2026-12-30");
}

test("visaci.cz: contact details pasted into the ticket link never get through", () => {
  const shows = parse("visaci-zamek", `<table><tr><th>Datum</th></tr><tr>
    <td><a href="/concert/2027/kladno"><span property="dc:date" content="2027-03-20T00:00:00+01:00">20.03.2027</span></a></td>
    <td><a href="/concert/2027/kladno">Kladno</a></td><td><a href="/concert/2027/kladno">BLACK ROAD CAFE</a></td>
    <td><a href="https://JANE DOE
+420 000 000 000" class="buy_ticket">Vstupenky</a></td></tr></table>`);
  assert.deepEqual(shows, [{
    date: "2027-03-20", title: "Visací zámek", city: "Kladno", venue: "BLACK ROAD CAFE", url: "https://visaci.cz/concert/2027/kladno",
  }]);
});

test("darkgamballe.cz", () => {
  const shows = parse("dark-gamballe", `<div><div class="event-centering"><time class="datetime" datetime="2027-03-06T20:00:57+01:00">6. 3. 2027</time>
    <span class="location">WALTARI TOUR ŽILINA</span><span class="city"> Žilina - SK, Smer klub 77 </span></div>
    <a class="buttons" href="https://www.darkgamballe.cz/event/zilina/">x</a></div>`);
  assert.deepEqual(shows, [{
    date: "2027-03-06", time: "20:00", title: "WALTARI TOUR ŽILINA", city: "Žilina", venue: "Smer klub 77", url: "https://www.darkgamballe.cz/event/zilina/",
  }]);
});

test("rybicky48.cz: played concerts are skipped", () => {
  const row = (cls: string, date: string) => `<article class="r48-concert-row ${cls}"><a class="r48-concert-detail-link" href="/koncerty/${date}-kacina/">
    <div class="r48-city">Kutná Hora</div><div class="r48-tourtag">Jeden koncert</div></a><div class="r48-venue">Zámek Kačina</div>
    <div class="r48-status"><a href="https://goout.net/x/">Vstupenky</a></div></article>`;
  const shows = parse("rybicky-48", row("", "2027-05-22") + row("r48-concert-row--past", "2026-12-19"));
  assert.equal(shows.length, 1);
  assert.equal(shows[0]?.date, "2027-05-22");
  assert.equal(shows[0]?.tickets, "https://goout.net/x/");
});

test("schema.org events: nested, with broken neighbours and promoter prefixes", () => {
  const shows = parse("meetfactory", `<script type="application/ld+json">{broken</script>
    <script type="application/ld+json">{"events":[{"@type":"MusicEvent","name":"RFP Concerts: Tom &amp; Jerry","startDate":"2027-01-27","doorTime":"17:00","url":"/d/1"},{"@type":"MusicEvent","name":"Off","startDate":"2027-01-28","eventStatus":"https://schema.org/EventCancelled"}]}</script>`);
  assert.deepEqual(shows, [{
    date: "2027-01-27", time: "17:00", title: "Tom & Jerry", city: "Praha", venue: "MeetFactory", url: "https://www.meetfactory.cz/d/1",
  }]);
});

test("kabinet, futurum and roxy", () => {
  assert.equal(parse("kabinet-muz", `<a class="program__item" href="/program/2027-02-18-prago-union"><h3 class="program__title">Prago Union</h3></a>`)[0]?.date, "2027-02-18");
  const f = parse("futurum", `<a class="event-lines" href="/program/x/"><div class="line-date">Neděle<br>14.02.2027</div><div class="event-lines-doors">19:00</div><div class="event-lines_title">DIRTY HONEY / US</div></a>`)[0];
  assert.deepEqual([f?.date, f?.time, f?.title], ["2027-02-14", "19:00", "DIRTY HONEY / US"]);
  const r = parse("roxy", `<a class="item" data-hashtags="#concert" href="/events/detail/1/x"><time class="date" datetime="2027-03-09 18:00"></time><h2 class="title">CARCASS</h2></a>`)[0];
  assert.deepEqual([r?.date, r?.time, r?.url], ["2027-03-09", "18:00", "https://www.roxy.cz/events/detail/1/x"]);
});
