import test from "node:test";
import assert from "node:assert/strict";
import { advance, nextRange } from "../api/_lib/discovery.ts";
import { gather, normalize, isKept } from "../api/_lib/gather.ts";
import handler from "../api/repos.ts";

test("split oversized windows without gaps and never request page 11", () => {
  const queue = [];
  const { range } = nextRange(queue, Date.now());
  queue.length = 0;
  advance(queue, range, 1200);
  const [recent, old] = queue.splice(0);
  assert.equal(old.from, range.from);
  assert.equal(old.to + 1, recent.from);
  assert.equal(recent.to, range.to);
  advance(queue, recent, 101);
  assert.equal(queue.shift().page, 2);
  advance(queue, { ...recent, from: recent.to, page: 10 }, 1500);
  assert.equal(queue.length, 0);
});

test("serve a verified fallback and keep the latest publication on failure", async (t) => {
  t.mock.method(console, "error", () => {});
  let response = new Response(null, { status: 404 });
  const fetch = t.mock.method(globalThis, "fetch", async () => response);
  async function read(url = "/api/repos") {
    const result = {};
    await handler({ url }, {
      writeHead(status, headers) { result.cache = headers["Cache-Control"]; },
      end(body) { result.data = JSON.parse(body); },
    });
    return result;
  }
  const seed = await read();
  assert.equal(seed.cache, "no-store");
  assert.ok(seed.data.repos.every(isKept));
  assert.ok(seed.data.repos.some(r => r.fullName === "its-ernest/redd" && r.hasPackageBlood));
  const published = { repos: [seed.data.repos[0]], asOf: "2030-01-01T00:00:00.000Z", totals: {} };
  response = Response.json(published);
  assert.deepEqual((await read()).data, published);
  response = Response.json({ ...published, repos: [], warnings: ["limit"] });
  const fallback = await read("/api/repos?refresh=1");
  assert.equal(fallback.cache, "no-store");
  assert.deepEqual(fallback.data.repos, published.repos);
  assert.ok(fetch.mock.calls.every(c => c.arguments[0].endsWith("/blood-index/index.json")));
});

test("discover redd, reject noise, retain uncertain projects and remove confirmed negatives", async (t) => {
  process.env.GITHUB_TOKEN = "test";
  t.mock.method(globalThis, "setTimeout", fn => fn());
  const item = (id) => ({ id, full_name: id === 1 ? "its-ernest/redd" : "test/" + id });
  const previous = [3, 4, 5, 6].map(id => ({ ...normalize(item(id), "old"), bloodFileCount: 2 }));
  let incomplete = false;
  t.mock.method(globalThis, "fetch", async url => {
    const { pathname, searchParams } = new URL(url);
    if (pathname.startsWith("/search/")) {
      const items = searchParams.get("q").includes('"for Blood"') ? [item(1), item(2)] : [];
      return Response.json({ items, total_count: items.length, incomplete_results: incomplete });
    }
    if (pathname === "/rate_limit") return new Response(null, { headers: { "x-ratelimit-remaining": "900" } });
    if (pathname === "/repositories/3") return new Response(null, { status: 503 });
    if (pathname === "/repositories/4") return new Response(null, { status: 404 });
    if (pathname.startsWith("/repositories/")) return Response.json(item(Number(pathname.split("/").pop())));
    if (pathname.includes("/git/trees/")) return Response.json({ tree: [], truncated: pathname.includes("/6/") });
    return new Response(null, { status: pathname === "/its-ernest/redd/HEAD/package.blood" ? 200 : 404 });
  });
  const queue = [];
  const data = await gather(previous, Date.now(), queue);
  assert.deepEqual(data.repos.map(r => r.id).sort(), [1, 3, 6]);
  assert.ok(queue.length);
  incomplete = true;
  await assert.rejects(gather(previous), /incomplete/);
});
