import type { RawShow } from "./types.ts";

/**
 * Concerts a person wrote down from public announcements, for bands whose own sites may not be read.
 * Take only the date, place and names, link to the announcement, and never let a program fill this in.
 * Leave out concerts at places that sources.ts reads, or a cancelled one would stay listed.
 */

/** The day somebody last compared this list with the announcements. Update it with every check. */
export const notedOn = "2026-12-31";

const FIXA_TOUR = "https://tojesenzace.cz/2026/12/16/vypsana-fixa-rozehraje-letosni-finale-idealu-19-12-v-lucerne-misto-predkapely-nastoupi-pingpongove-legendy/";
const MAJALES = "https://www.vecerni-praha.cz/majales-2027-odhalil-prvni-hvezdu-vystoupi-ewa-farna/";

const fixa = (date: string, city: string, venue: string): RawShow => ({ date, title: "Vypsaná fiXa", city, venue, url: FIXA_TOUR });
const farna = (date: string, city: string, venue: string, url: string): RawShow => ({ date, title: "Ewa Farna", city, venue, url });

const klondike = (date: string, title: string, slug: string): RawShow =>
  ({ date, title, city: "Pec pod Sněžkou", venue: "Klondike", url: `https://www.klondikeklub.cz/program/${slug}` });

export const noted: RawShow[] = [
  klondike("2027-01-09", "Monkey Business", "monkey-business-9-1-2027/"),
  klondike("2027-01-22", "PSH", "psh-2026/"),
  klondike("2027-01-23", "Vltava", "vltava-koncert-klondike-pec-pod-snezkou/"),
  klondike("2027-01-30", "Renne Dang", "trauma-party-renne-dang/"),
  klondike("2027-02-05", "Cocotte Minute + Mucha", "cocotte-minute-mucha/"),
  klondike("2027-02-13", "Queenways", "queenways/"),
  klondike("2027-02-19", "UDG + Poetika", "udg-poetika/"),
  klondike("2027-03-05", "Rest", "rest-4/"),
  klondike("2027-03-20", "Jamaron + Civilní Obrana", "jamaron-civilni-obrana-spolecne-az-ke-hvezdam/"),
  klondike("2027-03-27", "Mňága a Žďorp", "mnaga-a-zdorp-klondike-pec-pod-snezkou/"),
  { date: "2027-12-12", title: "Till Lindemann", city: "Praha", venue: "O2 Arena", url: "https://loudwire.com/till-lindemann-2027-world-tour/" },
  klondike("2027-02-27", "Vypsaná fiXa", "vypsana-fixa-2/"),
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
