/** Lowercases, strips diacritics and turns everything but letters and digits into single spaces. */
export function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

const COVER_ACT = /^ (revival|tribute|cover)\b/;

/** True when `name` appears in `title` as whole words and is not a cover act of that name. */
export function mentions(title: string, name: string): boolean {
  const needle = normalize(name);
  if (!needle) return false;
  const haystack = ` ${normalize(title)} `;
  let from = 0;
  for (;;) {
    const at = haystack.indexOf(` ${needle} `, from);
    if (at < 0) return false;
    if (!COVER_ACT.test(haystack.slice(at + needle.length + 1))) return true;
    from = at + 1;
  }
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
