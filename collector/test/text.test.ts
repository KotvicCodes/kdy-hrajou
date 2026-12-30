import assert from "node:assert/strict";
import { test } from "node:test";
import { cityKey, cleanUrl, isoDate, mentions, pragueToday } from "../src/text.ts";

test("band names match whole words, ignoring case, diacritics and punctuation", () => {
  assert.ok(mentions("VISACI ZAMEK + host", "Visací zámek"));
  assert.ok(mentions("CARCASS, ROTTEN SOUND, BAT", "Bat"));
  assert.ok(!mentions("Batushka", "Bat"));
  assert.ok(!mentions("Anything", "  "));
});

test("cover acts are not the band, unless the band also plays", () => {
  assert.ok(!mentions("Faith No More revival", "Faith No More"));
  assert.ok(mentions("Kabát revival + Kabát", "Kabát"));
});

test("cities compare without the venue", () => {
  assert.equal(cityKey("Ostrava, Přívoz"), cityKey("OSTRAVA"));
  assert.equal(cityKey("Praha - O2 Universum"), "praha");
  assert.equal(cityKey("Frýdek-Místek"), "frydek mistek");
});

test("links lose tracking codes and broken ones are dropped", () => {
  assert.equal(cleanUrl("https://goout.net/a/?_gl=1*x&_ga_AB=2&utm_source=q&id=3", "https://x.cz"), "https://goout.net/a/?id=3");
  assert.equal(cleanUrl("/koncert/1", "https://x.cz/a"), "https://x.cz/koncert/1");
  assert.equal(cleanUrl("https://JANE DOE\n+420 000 000 000", "https://x.cz"), undefined);
  assert.equal(cleanUrl("javascript:alert(1)", "https://x.cz"), undefined);
});

test("dates", () => {
  assert.equal(isoDate(2027, 2, 29), undefined);
  assert.equal(isoDate(2028, 2, 29), "2028-02-29");
  assert.equal(pragueToday(new Date("2026-12-30T23:30:00Z")), "2026-12-31");
});
