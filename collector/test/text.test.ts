import assert from "node:assert/strict";
import { test } from "node:test";
import { cityKey, cleanUrl, decodePage, headlines, isoDate, mentions, monthNumber, pragueToday } from "../src/text.ts";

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

test("tributes to a band are not the band", () => {
  assert.ok(!mentions("A Tribute to Kabát", "Kabát"));
  assert.ok(!mentions("Pocta Kabát", "Kabát"));
  assert.ok(!mentions("Kabát coverband", "Kabát"));
});

test("a common name has to stand on its own in the title", () => {
  const yes: [string, string][] = [
    ["Lucie", "Lucie"], ["LUCIE + host", "Lucie"], ["Architects / UK", "Architects"], ["Carcass, Rotten Sound, Bat", "Carcass"],
    ["Rest a hosté", "Rest"], ["Fource uvádí: Muse", "Muse"], ["Oskar Petr „75“, hosté: David Koller, Aneta", "David Koller"],
    ["Slipknot World Tour 2027", "Slipknot"], ["AC/DC", "AC/DC"], ["Mucha: Tour 2027", "Mucha"],
  ];
  const no: [string, string][] = [
    ["Lucie Bílá", "Lucie"], ["Lucie revival", "Lucie"], ["Queen Symphonic", "Queen"], ["The Everest", "Rest"],
    ["AC/DC tribute", "AC/DC"], ["Pavel Klusák: The Cure, architekti melancholie", "The Cure"],
    ["Nouvelle Vague - A date with Depeche Mode", "Depeche Mode"], ["Depeche Mode videoparty", "Depeche Mode"], ["Anything", " "],
  ];
  for (const [title, name] of yes) assert.ok(headlines(title, name), title);
  for (const [title, name] of no) assert.ok(!headlines(title, name), title);
});

test("Czech months in any form", () => {
  const forms = ["ledna", "Únor", "března", "duben", "května", "června", "ČERVENEC", "srpna", "září", "říjen", "listopadu", "prosinec"];
  assert.deepEqual(forms.map(monthNumber), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  assert.equal(monthNumber("července"), 7);
  assert.equal(monthNumber("x"), 0);
  assert.equal(monthNumber(""), 0);
});

test("pages are read in the encoding they declare", () => {
  const cp1250 = Uint8Array.from([0xf8, 0xed, 0x6a, 0x65, 0x6e]); // "říjen"
  assert.equal(decodePage(cp1250, "text/html; charset=windows-1250"), "říjen");
  const page = Buffer.concat([Buffer.from('<meta charset="windows-1250">'), cp1250]);
  assert.ok(decodePage(page, "text/html").endsWith("říjen"));
  assert.equal(decodePage(Buffer.from("říjen"), null), "říjen");
  assert.equal(decodePage(Buffer.from("říjen"), "text/html; charset=nonsense"), "říjen");
});
