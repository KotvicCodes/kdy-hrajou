import assert from "node:assert/strict";
import { test } from "node:test";
import { collect } from "../src/collect.ts";
import type { Band, RawShow, Source } from "../src/types.ts";

const band: Band = { id: "visaci", name: "Visací zámek", site: "https://v.cz" };
const at = (iso: string) => new Date(iso);
const show = (over: Partial<RawShow> = {}): RawShow =>
  ({ date: "2027-09-24", title: "VISACÍ ZÁMEK", city: "Ostrava", venue: "Barrák", url: "https://b.cz/1", ...over });
const source = (id: string, shows: RawShow[], bandId?: string): Source =>
  ({ id, name: id, url: `https://${id}.cz`, ...(bandId && { bandId }), parse: () => shows });
const page = async () => "";
const down = async () => { throw new Error("down"); };

test("the same show from the band and a club becomes one entry", async () => {
  const feed = await collect(
    [source("band", [show({ city: "Ostrava, Přívoz" })], "visaci"), source("club", [show({ time: "20:00", tickets: "https://t.cz" }), show({ title: "Someone else" })])],
    [band], null, page, at("2026-12-30T10:00:00Z"));
  assert.equal(feed.shows.length, 2);
  const joined = feed.shows.find((s) => s.bandId === "visaci");
  assert.deepEqual(joined?.sources, ["band", "club"]);
  assert.equal(joined?.time, "20:00");
  assert.equal(joined?.tickets, "https://t.cz");
});

test("past shows are left out, today's stay", async () => {
  const feed = await collect([source("club", [show({ date: "2026-12-29" }), show({ date: "2026-12-30" })])], [], null, page, at("2026-12-30T10:00:00Z"));
  assert.deepEqual(feed.shows.map((s) => s.date), ["2026-12-30"]);
});

test("a failed source keeps its shows and is reported", async () => {
  const sources = [source("club", [show()])];
  const first = await collect(sources, [band], null, page, at("2026-12-30T10:00:00Z"));
  const second = await collect(sources, [band], first, down, at("2026-12-31T10:00:00Z"));
  assert.deepEqual(second.shows, first.shows);
  assert.equal(second.sources[0]?.ok, false);
  assert.equal(second.sources[0]?.lastOk, "2026-12-30T10:00:00.000Z");
});

test("a page that suddenly lists nothing is distrusted for a week, then believed", async () => {
  const first = await collect([source("club", [show()])], [band], null, page, at("2026-12-30T10:00:00Z"));
  const next = await collect([source("club", [])], [band], first, page, at("2026-12-31T10:00:00Z"));
  assert.equal(next.shows.length, 1);
  assert.equal(next.sources[0]?.ok, false);
  const later = await collect([source("club", [])], [band], next, page, at("2027-01-07T10:00:00Z"));
  assert.equal(later.shows.length, 0);
  assert.equal(later.sources[0]?.ok, true);
});

test("when one of two sources fails, the other's removal still applies", async () => {
  const both = [source("band", [show()], "visaci"), source("club", [show()])];
  const first = await collect(both, [band], null, page, at("2026-12-30T10:00:00Z"));
  const fetchPage = async (url: string) => { if (url.includes("band")) throw new Error("down"); return ""; };
  const second = await collect(both, [band], first, fetchPage, at("2026-12-31T10:00:00Z"));
  assert.equal(second.shows.length, 1);
  assert.deepEqual(second.shows[0]?.sources, ["band", "club"]);
});

test("every known band on a shared bill gets the concert, under the fuller title", async () => {
  const guest: Band = { id: "guest", name: "Guest", site: "https://g.cz" };
  const feed = await collect(
    [source("band", [show({ title: "Visací zámek" })], "visaci"), source("club", [show({ title: "Visací zámek + Guest" })])],
    [band, guest], null, page, at("2026-12-30T10:00:00Z"));
  assert.deepEqual(feed.shows.map((s) => [s.bandId, s.title, s.sources]).sort(), [
    ["guest", "Visací zámek + Guest", ["club"]],
    ["visaci", "Visací zámek + Guest", ["band", "club"]],
  ]);
});

test("hand-written concerts are listed, and marked once nobody has checked them for long", async () => {
  const noted = { on: "2026-12-30", shows: [show(), show({ date: "2026-12-29" })] };
  const fresh = await collect([], [band], null, page, at("2026-12-30T10:00:00Z"), noted);
  assert.deepEqual(fresh.shows.map((s) => [s.date, s.bandId, s.sources]), [["2027-09-24", "visaci", ["noted"]]]);
  assert.equal(fresh.sources[0]?.ok, true);
  const old = await collect([], [band], fresh, page, at("2027-03-01T10:00:00Z"), noted);
  assert.equal(old.sources[0]?.ok, false);
  assert.equal(old.shows.length, 1);
});

test("cancelled concerts and dates that are typing errors are left out", async () => {
  const shows = [show(), show({ city: "Brno", title: "Visací zámek / ZRUŠENO" }), show({ city: "Zlín", venue: "zrušeno" }), show({ city: "Plzeň", date: "2035-01-01" })];
  const feed = await collect([source("club", shows)], [band], null, page, at("2026-12-30T10:00:00Z"));
  assert.deepEqual(feed.shows.map((s) => s.city), ["Ostrava"]);
});

test("a band whose name is common counts only when the title names it alone", async () => {
  const lucie: Band = { id: "lucie", name: "Lucie", site: "", alone: true };
  const shows = [show({ title: "Lucie Bílá" }), show({ title: "LUCIE", city: "Brno" })];
  const feed = await collect([source("club", shows)], [lucie], null, page, at("2026-12-30T10:00:00Z"));
  assert.deepEqual(feed.shows.map((s) => [s.title, s.bandId]).sort(), [["LUCIE", "lucie"], ["Lucie Bílá", undefined]]);
});

test("unknown bands listed by two sources appear once", async () => {
  const other = { title: "Someone Else" };
  const feed = await collect([source("a", [show(other)]), source("b", [show({ title: "SOMEONE ELSE" })])], [band], null, page, at("2026-12-30T10:00:00Z"));
  assert.deepEqual(feed.shows.map((s) => s.sources), [["a", "b"]]);
});

test("a band added to the catalogue is recognised in shows kept from a failed source", async () => {
  const sources = [source("club", [show()])];
  const first = await collect(sources, [], null, page, at("2026-12-30T10:00:00Z"));
  const second = await collect(sources, [band], first, down, at("2026-12-31T10:00:00Z"));
  assert.equal(second.shows[0]?.bandId, "visaci");
});
