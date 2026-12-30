import type { Band, Feed, RawShow, Show, Source, SourceStatus } from "./types.ts";
import { cityKey, mentions, pragueToday } from "./text.ts";

/** How long an empty page is treated as a fault when the source used to list upcoming shows. */
const EMPTY_GRACE_MS = 7 * 24 * 60 * 60 * 1000;

export type FetchPage = (url: string) => Promise<string>;

/**
 * Reads every source and builds the feed. A source that fails, or suddenly lists nothing, keeps its
 * previous shows, so a redesign never makes concerts vanish.
 */
export async function collect(
  sources: Source[], bands: Band[], previous: Feed | null, fetchPage: FetchPage, now: Date,
): Promise<Feed> {
  const today = pragueToday(now);
  const results = await Promise.all(sources.map(async (source) => {
    const before = previous?.sources.find((s) => s.id === source.id);
    const kept = (previous?.shows ?? []).filter((s) => s.sources.includes(source.id) && s.date >= today);
    let found: RawShow[] | null = null;
    try {
      found = source.parse(await fetchPage(source.url), source.url).filter((s) => s.date >= today && s.title);
    } catch {
      found = null;
    }
    const lastOk = before?.lastOk ?? null;
    const suspicious = found?.length === 0 && kept.length > 0
      && lastOk !== null && now.getTime() - Date.parse(lastOk) < EMPTY_GRACE_MS;
    const ok = found !== null && !suspicious;
    const shows: Show[] = ok
      ? found!.map((show) => ({ ...show, ...bandOf(show, source, bands), sources: [source.id] }))
      : kept.map((show) => ({ ...show, sources: [source.id] }));
    const status: SourceStatus = {
      id: source.id, name: source.name, ...(source.bandId && { bandId: source.bandId }),
      ok, lastOk: ok ? now.toISOString() : lastOk, count: shows.length,
    };
    return { shows, status };
  }));

  return {
    version: 1,
    generatedAt: now.toISOString(),
    sources: results.map((r) => r.status),
    bands,
    shows: merge(results.flatMap((r) => r.shows)),
  };
}

function bandOf(show: RawShow, source: Source, bands: Band[]): { bandId?: string } {
  const bandId = source.bandId ?? bands.find((band) => mentions(show.title, band.name))?.id;
  return bandId ? { bandId } : {};
}

/** Joins the same band, day and city reported by several sources. Earlier sources win on wording. */
export function merge(shows: Show[]): Show[] {
  const merged = new Map<string, Show>();
  shows.forEach((show, index) => {
    const key = show.bandId ? `${show.bandId}|${show.date}|${cityKey(show.city)}` : `#${index}`;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, { ...show });
      return;
    }
    existing.time ??= show.time;
    existing.tickets ??= show.tickets;
    if (existing.time === undefined) delete existing.time;
    if (existing.tickets === undefined) delete existing.tickets;
    existing.sources = [...new Set([...existing.sources, ...show.sources])];
  });
  return [...merged.values()].sort((a, b) =>
    a.date.localeCompare(b.date) || a.title.localeCompare(b.title, "cs") || a.city.localeCompare(b.city, "cs"));
}
