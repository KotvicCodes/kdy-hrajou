import * as cheerio from "cheerio";
import * as site from "./bandSites.ts";
import * as events from "./eventSites.ts";
import type { Band, RawShow, Source } from "./types.ts";
import { cleanUrl, isoDate, squash } from "./text.ts";

/**
 * Before adding a source, read its robots.txt, terms and page footer. Only names, dates, places and
 * links are taken, never descriptions or images. Read and turned down, because they forbid reuse or
 * automated reading: ewafarna.com and ewafarna.pl, vypsanafixa.cz, majales.cz, o2universum.cz,
 * o2arena.cz and kostelecno.cz. klondikeklub.cz refuses to show its robots.txt.
 */

export const bands: Band[] = [
  { id: "visaci-zamek", name: "Visací zámek", site: "https://visaci.cz/koncerty" },
  { id: "dark-gamballe", name: "Dark Gamballe", site: "https://www.darkgamballe.cz/dg-koncerty/" },
  { id: "rybicky-48", name: "Rybičky 48", site: "https://rybicky48.cz/koncerty/" },
  { id: "chinaski", name: "Chinaski", site: "https://chinaski.cz/koncerty/" },
  { id: "divokej-bill", name: "Divokej Bill", site: "https://divokejbill.cz/koncerty" },
  { id: "dymytry", name: "Dymytry", site: "https://www.dymytry.cz/koncerty/" },
  { id: "horkyze-slize", name: "Horkýže Slíže", site: "https://www.horkyzeslize.sk/koncerty/" },
  { id: "ine-kafe", name: "Iné Kafe", site: "https://inekafe.sk/koncerty" },
  { id: "krystof", name: "Kryštof", site: "https://www.krystof.net/koncerty/" },
  { id: "sto-zvirat", name: "Sto zvířat", site: "https://www.stozvirat.cz/index.php?lang=cze&page=koncerty" },
  { id: "tata-bojs", name: "Tata Bojs", site: "https://tatabojs.cz/" },
  { id: "tomas-klus", name: "Tomáš Klus", site: "https://www.tomasklus.cz/koncerty-vstupenky" },
  { id: "tri-sestry", name: "Tři sestry", site: "https://trisestry.cz/koncerty" },
  { id: "udg", name: "UDG", site: "https://udg.cz/" },
  { id: "wohnout", name: "Wohnout", site: "https://www.wohnout.cz/koncerty" },
  // Their terms forbid reusing the site without consent, so they are linked and never read. Halls,
  // festivals and noted.ts supply their concerts.
  { id: "ewa-farna", name: "Ewa Farna", site: "https://ewafarna.com/koncerty/" },
  { id: "vypsana-fixa", name: "Vypsaná fiXa", site: "https://vypsanafixa.cz/koncerty" },
];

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
      const cancelled = /Cancelled$/.test(String(event["eventStatus"]));
      if (!cancelled && /Event$/.test(String(event["@type"])) && /^\d{4}-\d\d-\d\d/.test(start) && event["name"]) {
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

/** A band's concert page, read as a source under the same id. */
function ownSite(bandId: string, parse: Source["parse"]): Source {
  const band = bands.find((b) => b.id === bandId)!;
  return { id: bandId, name: new URL(band.site).hostname.replace(/^www\./, ""), url: band.site, bandId, parse };
}

export const sources: Source[] = [
  ownSite("visaci-zamek", site.visaci),
  ownSite("dark-gamballe", site.darkGamballe),
  ownSite("rybicky-48", site.rybicky),
  ownSite("chinaski", site.chinaski),
  ownSite("divokej-bill", site.divokejBill),
  ownSite("dymytry", site.dymytry),
  ownSite("horkyze-slize", site.horkyzeSlize),
  ownSite("ine-kafe", site.ineKafe),
  ownSite("krystof", site.krystof),
  ownSite("sto-zvirat", site.stoZvirat),
  ownSite("tata-bojs", site.tataBojs),
  ownSite("tomas-klus", site.tomasKlus),
  ownSite("tri-sestry", site.triSestry),
  ownSite("udg", site.udg),
  ownSite("wohnout", site.wohnout),
  { id: "barrak", name: "Barrák, Ostrava", url: "https://www.barrak-club.cz/cz", parse: jsonLd("Barrák", "Ostrava") },
  { id: "meetfactory", name: "MeetFactory, Praha", url: "https://www.meetfactory.cz/cs/program/hudba", parse: jsonLd("MeetFactory", "Praha") },
  { id: "kabinet-muz", name: "Kabinet MÚZ, Brno", url: "https://www.kabinetmuz.cz/program", parse: kabinet },
  { id: "futurum", name: "Futurum, Praha", url: "https://futurum.musicbar.cz/program/", parse: futurum },
  { id: "roxy", name: "Roxy, Praha", url: "https://www.roxy.cz/", parse: roxy },
  { id: "stoun", name: "Stoun, Frýdek-Místek", url: "https://www.stoun.cz/program.ics", parse: events.stoun },
  { id: "milevsko", name: "DK Milevsko", url: "https://www.milevskem.cz/rss_program", parse: events.milevsko },
  { id: "labut", name: "KC Labuť, Říčany", url: "https://www.kclabut.cz/program", parse: events.labut },
  { id: "vysocina-fest", name: "Vysočina Fest, Jihlava", url: "https://www.vysocinafest.cz/lineup", parse: events.vysocinaFest },
  { id: "lazo-plazo", name: "Lážo Plážo Fest, Otrokovice", url: "https://lazoplazofest.cz/cs/program.html", parse: events.lazoPlazo },
  { id: "bolka-fest", name: "Bolka Fest, Mladá Boleslav", url: "https://www.bolkafest.cz/", parse: events.bolkaFest },
];
