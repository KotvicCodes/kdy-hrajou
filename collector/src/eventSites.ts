import * as cheerio from "cheerio";
import type { RawShow } from "./types.ts";
import { cleanUrl, isoDate, monthNumber, normalize, squash } from "./text.ts";

/** Parsers for halls and festivals that announce the bands whose own sites may not be read. */

const WEEKDAYS = ["nedele", "pondeli", "utery", "streda", "ctvrtek", "patek", "sobota"];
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
  const days = festivalDays(Number(year), monthNumber(month), Number(from), Number(to));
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

const praguePlace = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague", dateStyle: "short", timeStyle: "short" });

/** Finds the first day.month.year. */
function numericDate(text: string): string | undefined {
  const [, d, m, y] = text.match(/(\d{1,2})\s?[.,]\s?(\d{1,2})\s?[.,]\s?(\d{4})/) ?? [];
  return y ? isoDate(Number(y), Number(m), Number(d)) : undefined;
}

type Found = Omit<RawShow, "date"> & { date: string | undefined; time?: string | undefined; tickets?: string | undefined };

/** Reads every element that yields a date and a title. */
function each(html: string, selector: string, read: (row: cheerio.Cheerio<any>, $: cheerio.CheerioAPI) => Found): RawShow[] {
  const $ = cheerio.load(html);
  return $(selector).toArray().flatMap((el) => {
    const { date, time, tickets, ...show } = read($(el), $);
    if (!date || !show.title) return [];
    return [{ ...show, date, ...(time && /^\d\d:\d\d$/.test(time) && { time }), ...(tickets && { tickets }) }];
  });
}

const timeIn = (text: string): string | undefined => {
  const [, h, m] = text.match(/(?:^|[\s,|])(\d{1,2}):(\d\d)/) ?? [];
  return h && `${h.padStart(2, "0")}:${m}`;
};

/** A promoter. The place reads "Hall, City". */
export const fource = (html: string, page: string): RawShow[] =>
  each(html, "article:has(time)", (row) => {
    const parts = squash(row.find("p").last().text()).split(", ");
    return {
      date: row.find("time").attr("datetime")?.slice(0, 10), title: squash(row.find("h3").text()), city: parts.at(-1) ?? "", venue: parts.slice(0, -1).join(", "),
      url: cleanUrl(row.find("a").attr("href"), page) ?? page,
    };
  }).filter((show) => show.venue);

export const lucernaMusicBar = (html: string, page: string): RawShow[] =>
  each(html, "a.program-item[data-timestamp]", (row) => {
    const [date, time] = praguePlace.format(new Date(Number(row.attr("data-timestamp")) * 1000)).split(" ");
    return { date, time, title: squash(row.children("p").text()), city: "Praha", venue: "Lucerna Music Bar", url: cleanUrl(row.attr("href"), page) ?? page };
  });

export const rockCafe = (html: string, page: string): RawShow[] =>
  each(html, "a.list-item", (row) => {
    const when = row.find(".date").text();
    const music = /hudba|music/i.test(row.find(".type").text());
    return { date: music ? numericDate(when) : undefined, time: timeIn(when), title: squash(row.find("h2").text()), city: "Praha", venue: "Rock Café", url: cleanUrl(row.attr("href"), page) ?? page };
  });

export const sono = (html: string, page: string): RawShow[] =>
  each(html, ".event-future .event-item", (row) => ({
    date: numericDate(row.find(".date").text()), title: squash(row.find("h2").text()), city: "Brno", venue: "Sono", url: cleanUrl(row.find("a.link").attr("href"), page) ?? page,
  }));

export const fleda = (html: string, page: string): RawShow[] =>
  each(html, "li:has(time[datetime])", (row) => ({
    date: row.find("time").attr("datetime")?.slice(0, 10), time: row.find("time").attr("datetime")?.slice(11, 16),
    title: squash(row.find("h3").text()), city: "Brno", venue: "Fléda", url: cleanUrl(row.find("h3 a").attr("href"), page) ?? page,
  }));

export const melodka = (html: string, page: string): RawShow[] =>
  each(html, ".panel a[href*='/program/akce/']", (row) => {
    const [, d, m, y] = row.attr("href")?.match(/\/(\d\d)-(\d\d)-(\d{4})-/) ?? [];
    return { date: isoDate(Number(y), Number(m), Number(d)), title: squash(row.text()), city: "Brno", venue: "Melodka", url: cleanUrl(row.attr("href"), page) ?? page };
  });

export const modraVopice = (html: string, page: string): RawShow[] =>
  each(html, ".eventon_list_event", (row) => {
    const schema = row.find(".evo_event_schema");
    const [, y, m, d, time] = schema.find("[itemprop=startDate]").attr("content")?.match(/^(\d{4})-(\d+)-(\d+)T(\d\d:\d\d)/) ?? [];
    const off = /Cancelled$/.test(schema.find("[itemprop=eventStatus]").attr("content") ?? "");
    return {
      date: off ? undefined : isoDate(Number(y), Number(m), Number(d)), time, title: squash(row.find(".evcal_event_title").first().text()),
      city: "Praha", venue: "Modrá Vopice", url: cleanUrl(schema.find("a").attr("href"), page) ?? page,
    };
  });

export const malostranskaBeseda = (html: string, page: string): RawShow[] =>
  each(html, ".border-after:has(h4)", (row) => {
    const when = row.find(".text-uppercase:has(> b)").first().text();
    return {
      date: numericDate(when), time: timeIn(when), title: squash(row.find("h4").first().text()), city: "Praha", venue: "Malostranská beseda",
      url: page, tickets: cleanUrl(row.find("a.btn-primary").attr("href"), page),
    };
  }).filter((show) => !/^klub zad/i.test(show.title));

export const serikovka = (html: string, page: string): RawShow[] =>
  each(html, "a.mod-articles-link", (row) => {
    const [, when = "", title = ""] = squash(row.text()).match(/^([\d., ]+)\/ ?(.+)$/) ?? [];
    return { date: numericDate(when), title, city: "Plzeň", venue: "Šeříkovka", url: cleanUrl(row.attr("href"), page) ?? page };
  });

export const buenaVista = (html: string, page: string): RawShow[] =>
  each(html, "h2.nadpis", (row) => ({
    date: numericDate(row.nextAll("h4.podnadpis").first().text()), title: squash(row.text()), city: "Plzeň", venue: "Buena Vista Club", url: page,
  }));

/** The calendar in the page header holds the whole programme, one box per day. */
export const akropolis = (html: string, page: string): RawShow[] =>
  each(html, "div[id^='20'] a[href*='event_id=']", (row) => ({
    date: row.closest("div[id^='20']").attr("id")?.match(/^\d{4}-\d\d-\d\d$/)?.[0], title: squash(row.find(".banner_popup_title").text()),
    city: "Praha", venue: "Palác Akropolis", url: cleanUrl(row.attr("href"), page) ?? page,
  }));

export const rockForPeople = (html: string, page: string, today: string): RawShow[] =>
  each(html, "a.card--lineup", (row) => {
    row.find("sup").remove();
    return { date: upcoming(row.find(".card__hidden").text(), today), title: squash(row.find("h3").text()), city: "Hradec Králové", venue: "Rock for People", url: cleanUrl(row.attr("href"), page) ?? page };
  });

export const beatsForLove = (html: string, page: string): RawShow[] =>
  each(html, ".interpreti-den", (row) => ({
    date: numericDate(row.find(".date").text()), title: squash(row.find("h3").text()).replace(/ \([A-Z]{2}\)$/, ""), city: "Ostrava", venue: "Beats for Love",
    url: cleanUrl(row.find("a.full-size-link").attr("href"), page) ?? page,
  }));

/** Bands without a published day are left out until they get one. */
export const jamRock = (html: string, page: string): RawShow[] =>
  each(html, ".artist-grid article", (row) => ({
    date: row.find("time").attr("datetime"), title: squash(row.find("h3").text()), city: "Letohrad", venue: "JamRock", url: page,
  }));

export const votvirak = (html: string, page: string): RawShow[] => {
  const date = cheerio.load(html)(".hero-date time").attr("datetime");
  return each(html, ".hero-artists li", (row) => ({
    date, title: squash(row.text()), city: "Mikulov", venue: "Votvírák Warm Up", url: page,
  }));
};

/** Says in the place that the festival has not announced who plays when. The first day is used as the date. */
function wholeFestival(name: string, from: number, to: number, month: number): string {
  return `${name}, ${from}. až ${to}. ${month}., den ještě není známý`;
}

export const mightySounds = (html: string, page: string): RawShow[] => {
  const [, from, to, month, year] = cheerio.load(html)("body").text().match(/(\d{1,2})\.\s?[–-]\s?(\d{1,2})\.\s?(\d{1,2})\.\s?(\d{4})/) ?? [];
  return each(html, "article.band", (row) => ({
    date: isoDate(Number(year), Number(month), Number(from)), title: squash(row.find("h2").text()), city: "Tábor",
    venue: wholeFestival("Mighty Sounds", Number(from), Number(to), Number(month)), url: cleanUrl(row.find("a").attr("href"), page) ?? page,
  }));
};

/** The page does not state the dates. When this edition is over, its bands drop out until the year is updated here. */
const BRUTAL_ASSAULT = { year: 2027, month: 8, from: 4, to: 7 };

export const brutalAssault = (html: string, page: string): RawShow[] =>
  each(html, "a[href*='/band/']", (row) => ({
    date: isoDate(BRUTAL_ASSAULT.year, BRUTAL_ASSAULT.month, BRUTAL_ASSAULT.from), title: squash(row.text()), city: "Jaroměř",
    venue: wholeFestival("Brutal Assault", BRUTAL_ASSAULT.from, BRUTAL_ASSAULT.to, BRUTAL_ASSAULT.month), url: cleanUrl(row.attr("href"), page) ?? page,
  }));
