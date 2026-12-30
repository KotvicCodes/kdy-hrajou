import type { Band, Feed, RawShow, Show, Source, SourceStatus } from "./types.ts";
import { cityKey, mentions, pragueToday } from "./text.ts";

/** How long an empty page is treated as a fault when the source used to list upcoming shows. */
const EMPTY_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

/** How long hand-written concerts count as fresh. After that the app says when they were checked. */
const NOTED_FRESH_MS = 45 * 24 * 60 * 60 * 1000;
export const NOTED_ID = "noted";

export interface Noted {
  /** Day of the last check, YYYY-MM-DD. */
  on: string;
  shows: RawShow[];
}

export type FetchPage = (url: string) => Promise<string>;

/**
 * Reads every source and builds the feed. A source that fails, or suddenly lists nothing, keeps its
 * previous shows, so a redesign never makes concerts vanish.
 */
export async function collect(
  sources: Source[], bands: Band[], previous: Feed | null, fetchPage: FetchPage, now: Date, noted?: Noted,
): Promise<Feed> {
  const today = pragueToday(now);
  const results = await Promise.all(sources.map(async (source) => {
    const before = previous?.sources.find((s) => s.id === source.id);
    const kept = (previous?.shows ?? []).filter((s) => s.sources.includes(source.id) && s.date >= today);
    let found: RawShow[] | null = null;
    try {
      found = source.parse(await fetchPage(source.url), source.url, today).filter((s) => s.date >= today && s.title);
    } catch {
      found = null;
    }
    const lastOk = before?.lastOk ?? null;
    const suspicious = found?.length === 0 && kept.length > 0
      && lastOk !== null && now.getTime() - Date.parse(lastOk) < EMPTY_GRACE_MS;
    const ok = found !== null && !suspicious;
    const shows: Show[] = ok
      ? found!.flatMap((show) => perBand(show, source.id, bands, source.bandId))
      : kept.map((show) => ({ ...show, sources: [source.id] }));
    const status: SourceStatus = {
      id: source.id, name: source.name, ...(source.bandId && { bandId: source.bandId }),
      ok, lastOk: ok ? now.toISOString() : lastOk, count: shows.length,
    };
    return { shows, status };
  }));

  if (noted) {
    const checked = `${noted.on}T00:00:00.000Z`;
    const shows = noted.shows.filter((s) => s.date >= today).flatMap((show) => perBand(show, NOTED_ID, bands));
    results.push({
      shows,
      status: {
        id: NOTED_ID, name: "Ručně zapsaná oznámení", ok: now.getTime() - Date.parse(checked) < NOTED_FRESH_MS,
        lastOk: checked, count: shows.length,
      },
    });
  }

  return {
    version: 1,
    generatedAt: now.toISOString(),
    sources: results.map((r) => r.status),
    bands,
    shows: merge(results.flatMap((r) => r.shows), bands),
  };
}

/** One entry for every catalogue band on the bill, so each can join what other sources say about it. */
function perBand(show: RawShow, sourceId: string, bands: Band[], ownBandId?: string): Show[] {
  const ids = new Set(bands.filter((band) => mentions(show.title, band.name)).map((band) => band.id));
  if (ownBandId) ids.add(ownBandId);
  if (ids.size === 0) return [{ ...show, sources: [sourceId] }];
  return [...ids].map((bandId) => ({ ...show, bandId, sources: [sourceId] }));
}

/**
 * Joins the same band, day and city reported by several sources. Earlier sources win on wording,
 * unless a later one names more of the bands playing.
 */
export function merge(shows: Show[], bands: Band[]): Show[] {
  const billed = (title: string) => bands.filter((band) => mentions(title, band.name)).length;
  const merged = new Map<string, Show>();
  shows.forEach((show, index) => {
    const key = show.bandId ? `${show.bandId}|${show.date}|${cityKey(show.city)}` : `#${index}`;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, { ...show });
      return;
    }
    if (billed(show.title) > Math.max(1, billed(existing.title))) existing.title = show.title;
    existing.time ??= show.time;
    existing.tickets ??= show.tickets;
    if (existing.time === undefined) delete existing.time;
    if (existing.tickets === undefined) delete existing.tickets;
    existing.sources = [...new Set([...existing.sources, ...show.sources])];
  });
  return [...merged.values()].sort((a, b) =>
    a.date.localeCompare(b.date) || a.title.localeCompare(b.title, "cs") || a.city.localeCompare(b.city, "cs"));
}
