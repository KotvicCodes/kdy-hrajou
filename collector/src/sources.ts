import * as cheerio from "cheerio";
import * as site from "./bandSites.ts";
import * as events from "./eventSites.ts";
import { bands } from "./bands.ts";
import type { RawShow, Source } from "./types.ts";
import { cleanUrl, isoDate, squash } from "./text.ts";

/**
 * Before adding a source, read its robots.txt, terms and page footer. Only names, dates, places and
 * links are taken, never descriptions or images. Read and turned down, because they forbid reuse or
 * automated reading: ewafarna.com and ewafarna.pl, vypsanafixa.cz, majales.cz, o2universum.cz,
 * o2arena.cz, forumkarlin.cz, metalfest.cz, mastersofrock.cz and
 * kostelecno.cz. klondikeklub.cz refuses to show its robots.txt.
 */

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
  ownSite("argema", site.argema),
  ownSite("benjaming-s-clan", site.benjaming),
  ownSite("buty", site.buty),
  ownSite("cechomor", site.cechomor),
  ownSite("david-koller", site.davidKoller),
  ownSite("desmod", site.desmod),
  ownSite("harlej", site.harlej),
  ownSite("insania", site.insania),
  ownSite("jakub-smolik", site.jakubSmolik),
  ownSite("jaromir-nohavica", site.nohavica),
  ownSite("jelen", site.jelen),
  ownSite("karel-plihal", site.plihal),
  ownSite("krucipusk", site.krucipusk),
  ownSite("lenka-filipova", site.lenkaFilipova),
  ownSite("marek-ztraceny", site.marekZtraceny),
  ownSite("pokac", site.pokac),
  ownSite("prago-union", site.pragoUnion),
  ownSite("uz-jsme-doma", site.uzJsmeDoma),
  ownSite("zakazanyovoce", site.zakazanyOvoce),
  ownSite("znouzectnost", site.znouzectnost),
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
  { id: "fource", name: "Fource, pořadatel", url: "https://fource.cz/", parse: events.fource },
  { id: "lucerna-music-bar", name: "Lucerna Music Bar, Praha", url: "https://musicbar.cz/cs/program", parse: events.lucernaMusicBar },
  { id: "rock-cafe", name: "Rock Café, Praha", url: "https://rockcafe.cz/cs/program/", parse: events.rockCafe },
  { id: "akropolis", name: "Palác Akropolis, Praha", url: "https://palacakropolis.cz/work/33298", parse: events.akropolis },
  { id: "modra-vopice", name: "Modrá Vopice, Praha", url: "https://www.modravopice.cz/", parse: events.modraVopice },
  { id: "malostranska-beseda", name: "Malostranská beseda, Praha", url: "https://www.malostranska-beseda.cz/club/program", parse: events.malostranskaBeseda },
  { id: "sono", name: "Sono, Brno", url: "https://www.sono.cz/program/", parse: events.sono },
  { id: "fleda", name: "Fléda, Brno", url: "https://www.fleda.cz/program", parse: events.fleda },
  { id: "melodka", name: "Melodka, Brno", url: "https://melodka.cz/program/", parse: events.melodka },
  { id: "serikovka", name: "Šeříkovka, Plzeň", url: "https://www.serikovka.cz/", parse: events.serikovka },
  { id: "buena-vista", name: "Buena Vista Club, Plzeň", url: "https://www.buenavistaclub.cz/program-klubu.aspx", parse: events.buenaVista },
  { id: "rock-for-people", name: "Rock for People, Hradec Králové", url: "https://rockforpeople.cz/lineup/", parse: events.rockForPeople },
  { id: "beats-for-love", name: "Beats for Love, Ostrava", url: "https://www.b4l.cz/lineup/", parse: events.beatsForLove },
  { id: "mighty-sounds", name: "Mighty Sounds, Tábor", url: "https://www.mightysounds.cz/", parse: events.mightySounds },
  { id: "brutal-assault", name: "Brutal Assault, Jaroměř", url: "https://brutalassault.cz/en", parse: events.brutalAssault },
  { id: "jamrock", name: "JamRock, Letohrad", url: "https://jamrock.cz/", parse: events.jamRock },
  { id: "votvirak", name: "Votvírák, Mikulov", url: "https://www.votvirak.cz/", parse: events.votvirak },
];
