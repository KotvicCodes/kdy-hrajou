/** Lowercases, strips diacritics and turns everything but letters and digits into single spaces. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const COVER_ACT = /^ (revival|tribute|cover|coverband)\b/;
const HOMAGE = /\b(tribute to|pocta) $/;

/** True when `name` appears in `title` as whole words and is not a cover act of that name. */
export function mentions(title: string, name: string): boolean {
  const needle = normalize(name);
  if (!needle) return false;
  const haystack = ` ${normalize(title)} `;
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(` ${needle} `, from);
    if (at < 0) return false;
    if (!COVER_ACT.test(haystack.slice(at + needle.length + 1)) && !HOMAGE.test(haystack.slice(0, at + 1))) return true;
    from = at + 1;
  }
}

const CONNECTOR = /(?:^|\s)(?:a|and|und|support|supports|special|guest|guests|host|hoste|feat|ft|vs)(?=\s|$)/g;
const SEPARATOR = /[+&,/|;()\[\]•►>*]|\s[-–]+\s/g;
/** "Promoter presents: Band" names a band after the colon, "Critic: Band" is a talk about it. */
const PRESENTS = /^(presents?|uvadi|concerts|promotion|nation|support|host|hoste)$/;
/** Words that may stand next to a band's name without making it another act. */
const FILLER = /^(tour|turne|koncert|live|open|air|band|world|europe|european|summer|spring|winter|fall|stadium|anniversary|let|years|cz|sk|uk|us|usa|de|\p{L}*\p{N}[\p{L}\p{N}]*|vyprodano|zruseno|presunuto|hala)$/u;

function words(text: string): string[] {
  const parts = text.normalize("NFD").replace(/\p{M}+/gu, "").toLowerCase()
    .replace(SEPARATOR, " | ").replaceAll(":", " : ").replace(CONNECTOR, " | ").replace(/[^\p{L}\p{N}|:]+/gu, " ");
  return parts.split(" ").filter(Boolean);
}

/** Like `mentions`, for names that also occur inside others: only filler may share the name's part of the title. */
export function headlines(title: string, name: string): boolean {
  const all = words(title);
  const wanted = words(name);
  const fits = (from: number, step: number): boolean => {
    for (let i = from; i >= 0 && i < all.length && all[i] !== "|"; i += step) {
      if (all[i] === ":") return step > 0 || PRESENTS.test(all[i - 1] ?? "") || all[i - 1] === "|";
      if (!FILLER.test(all[i]!)) return false;
    }
    return true;
  };
  return wanted.length > 0 && all.some((_, at) =>
    wanted.every((word, i) => all[at + i] === word) && fits(at - 1, -1) && fits(at + wanted.length, 1));
}

/** "Ostrava, Barrák" and "Ostrava" are the same city. */
export function cityKey(city: string): string {
  return normalize(city.split(/,| - /)[0] ?? "");
}

const TRACKING = /^(utm_.*|_gl|_ga.*|fbclid|gclid|mc_[ce]id)$/i;

/** Resolves a link and drops tracking codes. Anything that is not a clean web address is rejected. */
export function cleanUrl(href: string | undefined, base: string): string | undefined {
  if (!href?.trim() || /\s/.test(href.trim())) return undefined;
  let url: URL;
  try {
    url = new URL(href.trim(), base);
  } catch {
    return undefined;
  }
  if (!/^https?:$/.test(url.protocol) || !url.hostname.includes(".") || url.username) return undefined;
  for (const key of [...url.searchParams.keys()]) if (TRACKING.test(key)) url.searchParams.delete(key);
  return url.href;
}

export function squash(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** Builds YYYY-MM-DD, or undefined when the day does not exist. */
export function isoDate(year: number, month: number, day: number): string | undefined {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return undefined;
  return date.toISOString().slice(0, 10);
}

const MONTHS = ["led", "uno", "bre", "dub", "kve", "cerven", "cervenec", "srp", "zar", "rij", "lis", "pro"];

/** Reads a Czech month in any form, such as "únor" or "února". Returns 0 for anything else. */
export function monthNumber(name: string): number {
  const word = normalize(name);
  if (/^cervenec|^cervence/.test(word)) return 7;
  if (/^cerven|^cervna/.test(word)) return 6;
  return MONTHS.findIndex((start) => word.startsWith(start)) + 1;
}

/** Decodes a page in the encoding it declares. Some older Czech sites are not in UTF-8. */
export function decodePage(bytes: Uint8Array, contentType: string | null): string {
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 2048));
  const charset = /charset=["']?([\w-]+)/i.exec(contentType ?? "")?.[1] ?? /<meta[^>]+charset=["']?([\w-]+)/i.exec(head)?.[1] ?? "utf-8";
  try {
    return new TextDecoder(charset).decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}

/** Today's date in Czechia. */
export function pragueToday(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Prague" }).format(now);
}

const SMALL_WORDS = new Set(["nad", "pod", "na", "u", "v", "ve", "při", "pri", "a"]);

/** Turns "ÚSTÍ NAD LABEM" into "Ústí nad Labem" and leaves normally written names alone. */
export function unshout(name: string): string {
  if (name !== name.toUpperCase()) return name;
  return name.toLowerCase().replace(/\p{L}+/gu, (word, at: number) =>
    at > 0 && SMALL_WORDS.has(word) ? word : word[0]!.toUpperCase() + word.slice(1));
}
