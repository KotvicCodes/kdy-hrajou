import assert from "node:assert/strict";
import { test } from "node:test";
import { noted, notedOn } from "../src/noted.ts";
import { bands } from "../src/bands.ts";
import { sources } from "../src/sources.ts";
import { cityKey, isoDate, mentions } from "../src/text.ts";

test("hand-written concerts are complete and name a known band", () => {
  for (const show of [{ date: notedOn }, ...noted]) {
    const [y, m, d] = show.date.split("-").map(Number);
    assert.equal(isoDate(y!, m!, d!), show.date);
  }
  for (const show of noted) {
    assert.ok(show.city && show.venue && URL.canParse(show.url), show.date);
    assert.ok(bands.some((band) => mentions(show.title, band.name)), show.title);
  }
  const keys = noted.map((s) => `${s.title}|${s.date}|${cityKey(s.city)}`);
  assert.equal(new Set(keys).size, keys.length);
});

test("sites that forbid it are never read", () => {
  const refused = /(^|\.)(ewafarna\.(com|pl)|vypsanafixa\.cz|majales\.cz|o2universum\.cz|o2arena\.cz|forumkarlin\.cz|metalfest\.cz|mastersofrock(cafe)?\.cz|kostelecno\.cz|klondikeklub\.cz|goout\.net)$/;
  for (const source of sources) assert.doesNotMatch(new URL(source.url).hostname, refused);
});
