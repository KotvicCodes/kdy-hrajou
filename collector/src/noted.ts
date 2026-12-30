import type { RawShow } from "./types.ts";

/**
 * Concerts a person wrote down from public announcements, for bands whose own sites may not be read.
 * Take only the date, place and names, link to the announcement, and never let a program fill this in.
 * Leave out concerts at places that sources.ts reads, or a cancelled one would stay listed.
 */

/** The day somebody last compared this list with the announcements. Update it with every check. */
export const notedOn = "2026-12-30";

const FIXA_TOUR = "https://tojesenzace.cz/2026/12/16/vypsana-fixa-rozehraje-letosni-finale-idealu-19-12-v-lucerne-misto-predkapely-nastoupi-pingpongove-legendy/";
const MAJALES = "https://www.vecerni-praha.cz/majales-2027-odhalil-prvni-hvezdu-vystoupi-ewa-farna/";

const fixa = (date: string, city: string, venue: string): RawShow => ({ date, title: "Vypsaná fiXa", city, venue, url: FIXA_TOUR });
const farna = (date: string, city: string, venue: string, url: string): RawShow => ({ date, title: "Ewa Farna", city, venue, url });

export const noted: RawShow[] = [
  fixa("2027-02-27", "Pec pod Sněžkou", "Klondike"),
  fixa("2027-03-06", "Londýn", "229"),
  fixa("2027-03-13", "České Budějovice", "KD Vltava"),
  fixa("2027-03-20", "Bratislava", "Randal Club"),
  fixa("2027-04-02", "Jablonec nad Nisou", "Eurocentrum"),
  farna("2027-04-17", "Plzeň", "Plzeňský Majáles", "https://www.plzenskymajales.cz/"),
  farna("2027-04-24", "Hradec Králové", "Hradecký Majáles, Flošna", MAJALES),
  farna("2027-05-01", "Praha", "Pražský Majáles, letiště Letňany", MAJALES),
  farna("2027-05-08", "Ostrava", "Ostravský Majáles, Dolní oblast Vítkovice", MAJALES),
  farna("2027-05-15", "Brno", "Brněnský Majáles, Výstaviště", MAJALES),
  farna("2027-06-27", "Kolín", "Coolin Festival, Kmochův ostrov", "https://kolinsky.denik.cz/volny-cas/festivaly-na-kolinsku-budou-nabite-brod-1995-a-coolin-odhaluji-prvni-hvezdy/"),
];
