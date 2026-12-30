import * as cheerio from "cheerio";
import type { RawShow } from "./types.ts";
import { cleanUrl, isoDate, squash, unshout } from "./text.ts";

/** Parsers for bands' own sites. Every show on such a page belongs to that band. */

type Doc = cheerio.CheerioAPI;
type Row = cheerio.Cheerio<any>;

/** Finds the first day.month.year, written with dots or slashes. */
function czechDate(text: string): string | undefined {
  const [, d, m, y] = text.match(/(\d{1,2})[./]\s?(\d{1,2})[./]\s?(\d{4})/) ?? [];
  return y ? isoDate(Number(y), Number(m), Number(d)) : undefined;
}

function clock(text: string): string | undefined {
  const [, h, m] = text.match(/(?:^|\s)(\d{1,2}):(\d\d)(?:\s|$)/) ?? [];
  return h && m ? `${h.padStart(2, "0")}:${m}` : undefined;
}

/** Splits "City, venue" at the first separator. */
function place(text: string, separator: RegExp): { city: string; venue: string } {
  const [city = "", ...rest] = squash(text).split(separator);
  return { city: unshout(squash(city)), venue: squash(rest.join(", ")) };
}

/** Reads every row that yields a date, and skips headings and broken rows. */
function rows(html: string, selector: string, read: ($: Doc, row: Row) => RowResult): RawShow[] {
  const $ = cheerio.load(html);
  return $(selector).toArray().flatMap((el) => {
    const { date, time, tickets, ...show } = read($, $(el));
    if (!date || !show.city) return [];
    return [{ ...show, date, ...(time && { time }), ...(tickets && { tickets }) }];
  });
}

type RowResult = Omit<RawShow, "date"> & { date: string | undefined; time?: string | undefined; tickets?: string | undefined };

export function visaci(html: string, page: string): RawShow[] {
  const $ = cheerio.load(html);
  return $("tr").toArray().flatMap((row) => {
    const date = $(row).find("[property='dc:date']").attr("content")?.slice(0, 10);
    const cells = $(row).find("td");
    const url = cleanUrl(cells.find("a").first().attr("href"), page);
    if (!date || !url) return [];
    const place = squash(cells.eq(2).text());
    return [{ date, title: "Visací zámek", city: squash(cells.eq(1).text()), venue: place, url }];
  });
}

export function darkGamballe(html: string, page: string): RawShow[] {
  const $ = cheerio.load(html);
  return $("time.datetime").toArray().flatMap((el) => {
    const stamp = $(el).attr("datetime") ?? "";
    const box = $(el).closest(".event-centering");
    const [city = "", ...venue] = squash(box.find(".city").text()).split(",");
    const url = cleanUrl(box.parent().find("a.buttons").first().attr("href"), page) ?? page;
    if (!/^\d{4}-\d\d-\d\dT/.test(stamp)) return [];
    return [{
      date: stamp.slice(0, 10), time: stamp.slice(11, 16),
      title: squash(box.find(".location").text()),
      city: city.replace(/ -? ?SK$/, "").trim(), venue: venue.join(",").trim(), url,
    }];
  });
}

export function rybicky(html: string, page: string): RawShow[] {
  const $ = cheerio.load(html);
  return $(".r48-concert-row").not(".r48-concert-row--past").toArray().flatMap((row) => {
    const url = cleanUrl($(row).find(".r48-concert-detail-link").attr("href"), page);
    const date = url?.match(/\/(\d{4}-\d\d-\d\d)-/)?.[1];
    if (!url || !date) return [];
    return [{
      date, title: squash($(row).find(".r48-tourtag").text()),
      city: squash($(row).find(".r48-city").text()), venue: squash($(row).find(".r48-venue").text()),
      url, tickets: cleanUrl($(row).find(".r48-status a").attr("href"), page),
    }];
  });
}

export const chinaski = (html: string, page: string): RawShow[] =>
  rows(html, ".e-con-inner:has(> .e-child .koncert-misto)", ($, row) => {
    const fields = row.find(".jet-listing-dynamic-field__content").toArray().map((el) => squash($(el).text()));
    return {
      date: czechDate(fields[0] ?? ""), title: "Chinaski", city: unshout(fields[1] ?? ""), venue: fields[2] ?? "",
      url: cleanUrl(row.find("a").first().attr("href"), page) ?? page,
    };
  });

export const divokejBill = (html: string, page: string): RawShow[] =>
  rows(html, "div.bg-white:has(.fa-calendar-days)", ($, row) => {
    const field = (icon: string) => squash(row.find(icon).first().parent().text());
    // Written as "street or venue, city".
    const parts = field(".fa-location-dot").split(",").map(squash);
    const ticket = row.find("a:has(.fa-ticket)").attr("href");
    return {
      date: czechDate(field(".fa-calendar-days")), time: clock(field(".fa-clock")),
      title: field(".fa-star") || "Divokej Bill", city: parts.at(-1) ?? "", venue: parts.slice(0, -1).join(", "),
      url: page, tickets: cleanUrl(ticket, page),
    };
  });

export const horkyzeSlize = (html: string, page: string): RawShow[] =>
  rows(html, ".concert-item-desktop", ($, row) => {
    const [date = "", where = "", title = ""] = row.find("h3").toArray().map((el) => squash($(el).text()));
    const parts = where.replace(/\s*\([A-Z]{2}\)$/, "").split(",").map(squash);
    return {
      date: czechDate(date), title, city: unshout(parts.at(-1) ?? ""), venue: parts.slice(0, -1).join(", "),
      url: page, tickets: cleanUrl(row.find("a").first().attr("href"), page),
    };
  });

export const ineKafe = (html: string, page: string): RawShow[] =>
  rows(html, "tr:has(> td > b)", ($, row) => {
    const cells = row.find("td").toArray().map((el) => squash($(el).text()));
    return {
      date: czechDate(cells[0] ?? ""), time: clock(cells[1] ?? ""), title: cells[3] ?? "",
      city: unshout((cells[2] ?? "").replace(/^[A-Z]{2} - /, "").replace(/ - .*$/, "")), venue: cells[3] ?? "",
      url: cleanUrl(row.find("a").first().attr("href"), page) ?? page,
    };
  });

export const krystof = (html: string, page: string): RawShow[] =>
  rows(html, "tr:has(td[data-label='Datum'])", ($, row) => {
    const cell = (label: string) => squash(row.find(`td[data-label='${label}']`).text());
    // Weekend stays read "6.8. - 8.8.2027": the first day counts.
    const [, day, month, year] = cell("Datum").match(/^(\d+)\.\s?(\d+)\.(?:\s?-.*?)?\s?(\d{4})$/) ?? [];
    const [, city, venue] = cell("Místo").match(/^(Praha|Brno|Ostrava|Plzeň|Olomouc) (.+)$/) ?? [];
    return {
      date: isoDate(Number(year), Number(month), Number(day)), title: cell("Akce"),
      city: city ?? cell("Místo"), venue: venue ?? cell("Akce"),
      url: page, tickets: cleanUrl(row.find("a[href^=http]").attr("href"), page),
    };
  });

export const stoZvirat = (html: string, page: string): RawShow[] =>
  rows(html, "article:has(.gigs-date)", ($, row) => {
    const when = row.find(".gigs-date");
    when.find("br").replaceWith(" ");
    const where = row.find(".gigs-place");
    const venue = squash(where.find("p").text());
    where.find("p").remove();
    const ticket = row.find("a").filter((_, el) => /vstupenky/i.test($(el).text())).attr("href");
    return {
      date: czechDate(when.text()), time: clock(squash(when.text())), title: "Sto zvířat",
      city: squash(where.text()), venue, url: page, tickets: cleanUrl(ticket, page),
    };
  });

export const tataBojs = (html: string, page: string): RawShow[] =>
  rows(html, ".modal-koncerty__koncert-wrapper", ($, row) => {
    const [date = "", city = "", venue = ""] = row.find("h3").toArray().map((el) => squash($(el).text()));
    return {
      date: czechDate(date), title: "Tata Bojs", city: city.replace(" p/", " pod "), venue,
      url: page, tickets: cleanUrl(row.find("a.button").attr("href"), page),
    };
  });

export const tomasKlus = (html: string, page: string): RawShow[] =>
  rows(html, ".blog-tile", ($, row) => ({
    date: czechDate(row.find(".blog-date").text()), title: squash(row.find(".blog-title").text()),
    city: squash(row.find(".blog-uchar3").text()), venue: squash(row.find(".blog-title").text()),
    url: cleanUrl(row.find(".blog-title a").attr("href"), page) ?? page,
  }));

export const triSestry = (html: string, page: string): RawShow[] =>
  rows(html, "[id^='m-koncert-']", ($, row) => ({
    date: row.attr("id")?.match(/(\d{4}-\d\d-\d\d)$/)?.[1], time: clock(squash(row.find("i").first().text())),
    title: squash(row.find("strong").first().text()), ...place(row.find("span").first().text(), /,| -/),
    url: page, tickets: cleanUrl(row.find("a[href*='/vstupenky/']").attr("href"), page),
  }));

export const wohnout = (html: string, page: string): RawShow[] =>
  rows(html, ".one-data", ($, row) => ({
    date: czechDate(row.find(".date-text").text()), title: squash(`Wohnout ${row.find(".note-text").text().match(/^\s*\+.*/s)?.[0] ?? ""}`), ...place(row.find(".name-text").text(), / - /),
    url: page, tickets: cleanUrl(row.find("a.ticket-text").attr("href"), page),
  }));

function jsonLdEvents(html: string): Record<string, any>[] {
  const $ = cheerio.load(html);
  return $("script[type='application/ld+json']").toArray().flatMap((el) => {
    try {
      return [JSON.parse($(el).text())].flat().filter((node) => /Event$/.test(String(node?.["@type"])));
    } catch {
      return [];
    }
  });
}

export const dymytry = (html: string, page: string): RawShow[] =>
  jsonLdEvents(html).flatMap((event) => {
    // Dates come unpadded, for example 2027-2-5T20:00+1:00.
    const [, y, m, d, time] = String(event["startDate"]).match(/^(\d{4})-(\d+)-(\d+)(?:T(\d\d:\d\d))?/) ?? [];
    const date = isoDate(Number(y), Number(m), Number(d));
    const title = squash(String(event["name"] ?? ""));
    const where = squash(String([event["location"]].flat()[0]?.name ?? ""));
    const festivalCity = title.match(/^ROCK IN (.+)$/)?.[1];
    const { city, venue } = festivalCity
      ? { city: festivalCity, venue: where.replace(`${festivalCity}, `, "") || "Rock in" } : place(where, /, /);
    if (!date || !city) return [];
    return [{ date, ...(time && { time }), title, city, venue, url: cleanUrl(event["url"], page) ?? page }];
  });

export const udg = (html: string, page: string): RawShow[] =>
  jsonLdEvents(html).flatMap((event) => {
    const date = String(event["startDate"]).slice(0, 10);
    const where = squash(String(event["location"]?.name ?? ""));
    // Either "With whom / City / Venue" or "City, address".
    const parts = where.split(" / ").map(squash);
    const { city, venue } = parts.length >= 3
      ? { city: parts.at(-2)!, venue: parts.at(-1)! } : place(where, /, /);
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || !city) return [];
    const tickets = cleanUrl(event["offers"]?.url, page);
    return [{ date, title: squash(String(event["name"])), city, venue, url: page, ...(tickets && { tickets }) }];
  });
