import { setTimeout as pause } from "node:timers/promises";
import { decodePage } from "./text.ts";

const TIMEOUT_MS = 20_000;
const RETRY_AFTER_MS = 10_000;

/** Why a site could not be read, and whether asking again makes sense. */
interface Failure {
  reason: string;
  again: boolean;
}

async function visit(url: string): Promise<string | Failure> {
  try {
    const response = await fetch(url, {
      headers: { "user-agent": "KdyHrajou/0.1 (non-commercial concert list, one visit a day)" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel();
      return { reason: `HTTP ${response.status}`, again: response.status >= 500 };
    }
    return decodePage(new Uint8Array(await response.arrayBuffer()), response.headers.get("content-type"));
  } catch (error) {
    const { name, cause } = error as Error & { cause?: { code?: string } };
    return { reason: cause?.code ?? name, again: true };
  }
}

/** Reads a page. An unreachable site gets one more try, but one that refuses us is left alone until the next day. */
export async function fetchPage(url: string, wait = RETRY_AFTER_MS, log: (line: string) => void = console.log): Promise<string> {
  let page = await visit(url);
  if (typeof page !== "string" && page.again) {
    await pause(wait);
    page = await visit(url);
  }
  if (typeof page === "string") return page;
  log(`${new URL(url).hostname}: ${page.reason}`);
  throw new Error(page.reason);
}
