import * as cheerio from "cheerio";
import type { Band, RawShow, Source } from "./types.ts";
import { cleanUrl, isoDate, squash } from "./text.ts";

/**
 * Before adding a source, read its robots.txt and terms. Only names, dates, places and links are
 * taken, never descriptions or images.
 */

export const bands: Band[] = [
  { id: "visaci-zamek", name: "Visací zámek", site: "https://visaci.cz/koncerty" },
  { id: "dark-gamballe", name: "Dark Gamballe", site: "https://www.darkgamballe.cz/dg-koncerty/" },
  { id: "rybicky-48", name: "Rybičky 48", site: "https://rybicky48.cz/koncerty/" },
  // Their terms forbid reusing the site without consent, so it is linked and never read.
  { id: "vypsana-fixa", name: "Vypsaná fiXa", site: "https://vypsanafixa.cz/koncerty" },
];

function visaci(html: string, page: string): RawShow[] {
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

function darkGamballe(html: string, page: string): RawShow[] {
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

function rybicky(html: string, page: string): RawShow[] {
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

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : value == null ? [] : [value];
}

/** Reads schema.org events, wherever they are nested. */
function jsonLd(venue: string, city: string) {
  return (html: string, page: string): RawShow[] => {
    const $ = cheerio.load(html);
    const shows: RawShow[] = [];
    const visit = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(visit);
      if (!node || typeof node !== "object") return;
      const event = node as Record<string, unknown>;
      const start = String(event["startDate"] ?? "");
      if (/Event$/.test(String(event["@type"])) && /^\d{4}-\d\d-\d\d/.test(start) && event["name"]) {
        const offer = asArray(event["offers"])[0] as Record<string, unknown> | undefined;
        const time = start.slice(11, 16) || String(event["doorTime"] ?? "");
        const tickets = cleanUrl(offer?.["url"] as string | undefined, page);
        shows.push({
          date: start.slice(0, 10), ...(/^\d\d:\d\d$/.test(time) && { time }),
          title: squash(cheerio.load(String(event["name"])).text()).replace(/^(RFP Concerts|Live Nation|Octopus Promotion): /, ""),
          city, venue, url: cleanUrl(event["url"] as string | undefined, page) ?? tickets ?? page,
          ...(tickets && { tickets }),
        });
      }
      Object.values(event).forEach(visit);
    };
    $("script[type='application/ld+json']").each((_, el) => {
      try {
        visit(JSON.parse($(el).text()));
      } catch {
        // One malformed block must not hide the others.
      }
    });
    return shows;
  };
}

function kabinet(html: string, page: string): RawShow[] {
  const $ = cheerio.load(html);
  return $("a.program__item").toArray().flatMap((el) => {
    const url = cleanUrl($(el).attr("href"), page);
    const date = url?.match(/\/program\/(\d{4}-\d\d-\d\d)-/)?.[1];
    if (!url || !date) return [];
    return [{ date, title: squash($(el).find(".program__title").text()), city: "Brno", venue: "Kabinet MÚZ", url }];
  });
}

function futurum(html: string, page: string): RawShow[] {
  const $ = cheerio.load(html);
  return $("a.event-lines").toArray().flatMap((el) => {
    const [, d, m, y] = $(el).find(".line-date").text().match(/(\d\d)\.(\d\d)\.(\d{4})/) ?? [];
    const date = isoDate(Number(y), Number(m), Number(d));
    const url = cleanUrl($(el).attr("href"), page);
    const time = squash($(el).find(".event-lines-doors").text());
    if (!date || !url) return [];
    return [{
      date, ...(/^\d\d:\d\d$/.test(time) && { time }),
      title: squash($(el).find(".event-lines_title").text()), city: "Praha", venue: "Futurum", url,
    }];
  });
}

function roxy(html: string, page: string): RawShow[] {
  const $ = cheerio.load(html);
  return $("a.item[data-hashtags]").toArray().flatMap((el) => {
    const [date = "", time = ""] = ($(el).find("time.date").attr("datetime") ?? "").split(" ");
    const url = cleanUrl($(el).attr("href"), page);
    if (!/^\d{4}-\d\d-\d\d$/.test(date) || !url) return [];
    return [{
      date, ...(/^\d\d:\d\d$/.test(time) && { time }),
      title: squash($(el).find(".title").first().text()), city: "Praha", venue: "Roxy", url,
    }];
  });
}

export const sources: Source[] = [
  { id: "visaci-zamek", name: "visaci.cz", url: "https://visaci.cz/koncerty", bandId: "visaci-zamek", parse: visaci },
  { id: "dark-gamballe", name: "darkgamballe.cz", url: "https://www.darkgamballe.cz/dg-koncerty/", bandId: "dark-gamballe", parse: darkGamballe },
  { id: "rybicky-48", name: "rybicky48.cz", url: "https://rybicky48.cz/koncerty/", bandId: "rybicky-48", parse: rybicky },
  { id: "barrak", name: "Barrák, Ostrava", url: "https://www.barrak-club.cz/cz", parse: jsonLd("Barrák", "Ostrava") },
  { id: "meetfactory", name: "MeetFactory, Praha", url: "https://www.meetfactory.cz/cs/program/hudba", parse: jsonLd("MeetFactory", "Praha") },
  { id: "kabinet-muz", name: "Kabinet MÚZ, Brno", url: "https://www.kabinetmuz.cz/program", parse: kabinet },
  { id: "futurum", name: "Futurum, Praha", url: "https://futurum.musicbar.cz/program/", parse: futurum },
  { id: "roxy", name: "Roxy, Praha", url: "https://www.roxy.cz/", parse: roxy },
];
