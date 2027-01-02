// node --test tests/repos.test.mjs (Node 24)
import { registerHooks } from "node:module";
import assert from "node:assert/strict";
import { test } from "node:test";

test("only clean gathers replace the shared index", async (t) => {
  process.env.VERCEL_ENV = "production";
  process.env.RUNTIME_CACHE_DISABLE_BUILD_CACHE = "true";
  let now = Date.now();
  t.mock.method(Date, "now", () => now);
  const partial = { repos: [], warnings: ["rate limited"] };
  const gather = t.mock.fn(async () => partial);
  globalThis.gather = gather;
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      if (specifier !== "./_lib/gather.js") return next(specifier, context);
      return { shortCircuit: true, url: "data:text/javascript,export const gather = globalThis.gather" };
    },
  });
  t.after(() => { hooks.deregister(); delete globalThis.gather; });

  async function request(instance, url = "/api/repos") {
    const { default: handler } = await import(`../api/repos.ts?${instance}`);
    const result = {};
    await handler({ url }, {
      writeHead(status, headers) {
        result.status = status;
        result.cache = headers["Cache-Control"];
      },
      end(body) { result.data = JSON.parse(body); },
    });
    return result;
  }

  const empty = await request(1);
  assert.equal(empty.status, 503);
  assert.equal(empty.cache, "no-store");
  now += 300_000;
  const good = { repos: ["a", "b"], totals: {}, asOf: new Date(now).toISOString() };
  gather.mock.mockImplementation(async () => good);
  assert.deepEqual((await request(1)).data, good);
  assert.deepEqual((await request(2)).data, good);
  assert.equal(gather.mock.callCount(), 2);

  now += 21_600_000;
  gather.mock.mockImplementation(async () => partial);
  const stale = await request(3);
  assert.equal(stale.cache, "no-store");
  assert.deepEqual(stale.data.repos, good.repos);
  assert.equal(stale.data.asOf, good.asOf);
  assert.ok(stale.data.warnings.length);
  now += 299_999;
  assert.deepEqual(await request(3), stale);
  assert.equal(gather.mock.callCount(), 3);
  assert.deepEqual(await request(4), stale);

  now++;
  const recovered = { ...good, repos: ["c"], asOf: new Date(now).toISOString() };
  gather.mock.mockImplementation(async () => recovered);
  assert.deepEqual((await request(3)).data, recovered);
  assert.deepEqual((await request(4)).data, recovered);
  assert.equal((await request(4, "/api/repos?refresh=1")).cache, "no-store");
  assert.equal(gather.mock.callCount(), 5);
});
