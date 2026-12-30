import * as cheerio from "cheerio";
import type { RawShow } from "./types.ts";
import { cleanUrl, isoDate, normalize, squash } from "./text.ts";

/** Parsers for halls and festivals that announce the bands whose own sites may not be read. */

const WEEKDAYS = ["nedele", "pondeli", "utery", "streda", "ctvrtek", "patek", "sobota"];
const MONTHS = ["ledna", "unora", "brezna", "dubna", "kvetna", "cervna", "cervence", "srpna", "zari", "rijna", "listopadu", "prosince"];
const LINEUP_DAYS = 4;

function weekday(date: string): string {
  return WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()]!;
}

/**
 * Finds the year of a "Pátek 19. 2." that states none: this year's or next year's date, whichever is
 * not past. The weekday has to agree, so an old page never turns into a future concert.
 */
function upcoming(text: string, today: string): string | undefined {
  const [, name = "", d, m] = normalize(text).match(/([a-z]+) (\d{1,2}) (\d{1,2})\b/) ?? [];
  const year = Number(today.slice(0, 4));
  return [year, year + 1]
    .map((y) => isoDate(y, Number(m), Number(d)))
    .find((date) => date && date >= today && weekday(date) === name);
}

/** Maps weekday names to dates for a festival that runs from one day to another. */
function festivalDays(year: number, month: number, from: number, to: number): Map<string, string> {
  const days = new Map<string, string>();
  for (let day = from; day <= to && day < from + LINEUP_DAYS; day++) {
    const date = isoDate(year, month, day);
    if (date) days.set(weekday(date), date);
  }
  return days;
}

/** The hall's public calendar feed. Times are in UTC. */
export function stoun(ics: string, page: string): RawShow[] {
  const prague = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague", dateStyle: "short", timeStyle: "short" });
  return ics.replace(/\r?\n[ \t]/g, "").split("BEGIN:VEVENT").slice(1).flatMap((event) => {
    const field = (name: string) => event.match(new RegExp(`^${name}(?:;[^:\\r\\n]*)?:(.*)$`, "m"))?.[1]?.replace(/\\([,;\\])/g, "$1").trim() ?? "";
    const [, y, mo, d, h, mi] = field("DTSTART").match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)\d\dZ$/) ?? [];
    if (!y || field("STATUS") === "CANCELLED" || !field("CATEGORIES").split(",").includes("Koncert")) return [];
    const [date = "", time = ""] = prague.format(new Date(`${y}-${mo}-${d}T${h}:${mi}:00Z`)).split(" ");
    return [{ date, time, title: squash(field("SUMMARY")), city: "Frýdek-Místek", venue: "Stoun", url: cleanUrl(field("URL"), page) ?? page }];
  });
}

/** The town's RSS programme. The publication date is the start of the event, in local time. */
export function milevsko(rss: string, page: string): RawShow[] {
  const $ = cheerio.load(rss, { xml: true });
  return $("item").toArray().flatMap((el) => {
    const item = $(el);
    const categories = item.children("category").toArray().map((c) => $(c).text());
    const [, d, name, y, time] = item.children("pubDate").text().match(/(\d{1,2}) ([A-Z][a-z]{2}) (\d{4}) (\d\d:\d\d)/) ?? [];
    const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].indexOf(name ?? "") + 1;
    const date = month ? isoDate(Number(y), month, Number(d)) : undefined;
    const url = cleanUrl(item.children("link").text(), page);
    if (!date || !time || !url || !categories.includes("Koncert")) return [];
    const venue = squash(cheerio.load(item.children("description").text())("p").eq(1).text());
    return [{ date, time, title: squash(item.children("title").text()), city: "Milevsko", venue, url }];
  });
}

export function labut(html: string, page: string, today: string): RawShow[] {
  const $ = cheerio.load(html);
  return $(".js-programTile.koncerty").toArray().flatMap((el) => {
    const day = $(el).find(".program-textWrap p");
    const date = upcoming(`${day.eq(1).text()} ${day.eq(0).text()}`, today);
    const link = $(el).find("h2 a").first();
    const url = cleanUrl(link.attr("href"), page);
    const time = squash($(el).find(".program-textWrapTwo").text());
    if (!date || !url) return [];
    return [{ date, ...(/^\d\d:\d\d$/.test(time) && { time }), title: squash(link.text()), city: "Říčany", venue: "KC Labuť", url }];
  });
}

/** Artists without a published day are left out until they get one. */
export function vysocinaFest(html: string, page: string, today: string): RawShow[] {
  const $ = cheerio.load(html);
  return $(".lineup-artist-card").toArray().flatMap((el) => {
    const link = $(el).find("h2 a").first();
    const date = upcoming($(el).children("p").first().text(), today);
    if (!date) return [];
    return [{ date, title: squash(link.text()), city: "Jihlava", venue: "Vysočina Fest", url: cleanUrl(link.attr("href"), page) ?? page }];
  });
}

export function lazoPlazo(html: string, page: string): RawShow[] {
  const $ = cheerio.load(html);
  const [, from, to, month = "", year] = normalize($("title").text()).match(/(\d{1,2}) a (\d{1,2}) ([a-z]+) (\d{4})/) ?? [];
  const days = festivalDays(Number(year), MONTHS.indexOf(month) + 1, Number(from), Number(to));
  return $(".kapela").toArray().flatMap((el) => {
    const day = ($(el).attr("class") ?? "").split(/\s+/).find((name) => days.has(name));
    if (!day) return [];
    return [{ date: days.get(day)!, title: squash($(el).find("h2").text()), city: "Otrokovice", venue: "Lážo Plážo Fest", url: page }];
  });
}

/** Each "(pátek)" is followed by one heading with the day's bands, repeated for other screen sizes. */
export function bolkaFest(html: string, page: string): RawShow[] {
  const $ = cheerio.load(html);
  const [, from, to, month, year] = $("h1").text().match(/(\d{1,2})\.\s?-\s?(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})/) ?? [];
  const days = festivalDays(Number(year), Number(month), Number(from), Number(to));
  const shows = new Map<string, RawShow>();
  let date: string | undefined;
  $(".uk-h3, h2").each((_, el) => {
    const day = $(el).text().match(/^\s*\(([^)]+)\)\s*$/)?.[1];
    if (day) {
      date = days.get(normalize(day));
      return;
    }
    if (!date || !$(el).is("h2")) return;
    const bands = ($(el).html() ?? "").split(/<br\s*\/?>/).map((name) => squash(cheerio.load(name).text()));
    if (bands.length < 2) {
      date = undefined;
      return;
    }
    for (const title of bands.filter(Boolean)) {
      shows.set(`${date}|${title}`, { date, title, city: "Mladá Boleslav", venue: "Bolka Fest", url: page });
    }
  });
  return [...shows.values()];
}
