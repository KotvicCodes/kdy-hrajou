/** One concert as read from a single source, before merging. */
export interface RawShow {
  /** Local calendar date in Czechia, YYYY-MM-DD. */
  date: string;
  /** Local start time, HH:MM, when the source states one. */
  time?: string;
  title: string;
  city: string;
  venue: string;
  /** Page describing the show. */
  url: string;
  /** Where to buy, when the source links to it. */
  tickets?: string;
}

export interface Show extends RawShow {
  /** Catalogue band playing, when recognised. */
  bandId?: string;
  sources: string[];
}

export interface Band {
  id: string;
  name: string;
  /** The band's own page, for people to open. Empty when unknown. */
  site: string;
  /** The name is too common to be trusted inside a longer one. Used by the collector only. */
  alone?: boolean;
}

export interface Source {
  id: string;
  name: string;
  url: string;
  /** Set when the source is a band's own site: every show is that band's. */
  bandId?: string;
  /** `today` is the date in Czechia, for pages that leave out the year. */
  parse: (body: string, pageUrl: string, today: string) => RawShow[];
}

export interface SourceStatus {
  id: string;
  name: string;
  bandId?: string;
  ok: boolean;
  /** Last time the source was read successfully, ISO timestamp. */
  lastOk: string | null;
  count: number;
}

export interface Feed {
  version: 1;
  generatedAt: string;
  sources: SourceStatus[];
  bands: Band[];
  shows: Show[];
}
