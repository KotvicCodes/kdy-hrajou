import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import { fetchPage } from "../src/fetchPage.ts";

/** Answers with the given statuses in turn and counts the visits. */
async function visits(statuses: number[]) {
  let count = 0;
  const server = createServer((_, response) => {
    response.statusCode = statuses[count++] ?? 200;
    response.end("page");
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const lines: string[] = [];
  const result = await fetchPage(`http://127.0.0.1:${(server.address() as AddressInfo).port}/a?b=c`, 1, (line) => lines.push(line)).catch((e: Error) => e.message);
  await new Promise((done) => { server.close(done); server.closeAllConnections(); });
  return { result, count, lines };
}

test("a site that is down for a moment gets a second try", async () => {
  assert.deepEqual(await visits([503]), { result: "page", count: 2, lines: [] });
  assert.deepEqual(await visits([503, 502, 200]), { result: "HTTP 502", count: 2, lines: ["127.0.0.1: HTTP 502"] });
});

test("a site that refuses us is not asked again", async () => {
  assert.deepEqual(await visits([403]), { result: "HTTP 403", count: 1, lines: ["127.0.0.1: HTTP 403"] });
});

test("an unreachable site is reported by its error", async () => {
  const lines: string[] = [];
  await assert.rejects(fetchPage("http://127.0.0.1:1/", 1, (line) => lines.push(line)));
  assert.equal(lines.length, 1);
  assert.match(lines[0]!, /^127\.0\.0\.1: /);
});
