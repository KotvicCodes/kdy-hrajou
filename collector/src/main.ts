import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { collect, NOTED_ID } from "./collect.ts";
import { noted, notedOn } from "./noted.ts";
import { bands } from "./bands.ts";
import { sources } from "./sources.ts";
import { decodePage } from "./text.ts";
import type { Feed } from "./types.ts";

// npm scripts always run in the collector folder.
const output = resolve("../public/data/feed.json");

/** Says why a site could not be read, so the daily run shows whether it refuses us or is down. */
async function visit(url: string): Promise<Response> {
  const host = new URL(url).hostname;
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "user-agent": "KdyHrajou/0.1 (non-commercial concert list, one visit a day)" },
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    const { name, cause } = error as Error & { cause?: { code?: string } };
    console.log(`${host}: ${cause?.code ?? name}`);
    throw error;
  }
  if (!response.ok) {
    console.log(`${host}: HTTP ${response.status}, ${response.headers.get("server") ?? "unknown server"}`);
    throw new Error(`HTTP ${response.status}`);
  }
  return response;
}

async function fetchPage(url: string): Promise<string> {
  const response = await visit(url);
  return decodePage(new Uint8Array(await response.arrayBuffer()), response.headers.get("content-type"));
}

async function readPrevious(): Promise<Feed | null> {
  try {
    return JSON.parse(await readFile(output, "utf8")) as Feed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
    throw error;
  }
}

const feed = await collect(sources, bands, await readPrevious(), fetchPage, new Date(), { on: notedOn, shows: noted });
await mkdir(dirname(output), { recursive: true });
await writeFile(`${output}.tmp`, `${JSON.stringify(feed, null, 1)}\n`);
await rename(`${output}.tmp`, output);

for (const s of feed.sources) console.log(`${s.ok ? "ok    " : "FAILED"} ${s.id}: ${s.count}`);
console.log(`${feed.shows.length} shows`);
if (feed.sources.every((s) => !s.ok || s.id === NOTED_ID)) process.exitCode = 1;
