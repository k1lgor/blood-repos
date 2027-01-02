import type { IncomingMessage, ServerResponse } from "node:http";
import { gather } from "./_lib/gather.js";
import type { Snapshot } from "../src/lib/types.js";

/**
 * GET /api/repos            -> cached snapshot (gathers on cold start)
 * GET /api/repos?refresh=1  -> force regather (rate-guarded to once / 5 min)
 *
 * Plain Node req/res handler: works as a Vercel Node serverless function
 * and mounted directly by the local dev server (server/dev.ts).
 * In-memory cache lives per warm instance; CDN cache headers do the rest.
 */

const TTL_MS = 6 * 60 * 60 * 1000;
const MIN_REFRESH_MS = 5 * 60 * 1000;

let cache: { snapshot: Snapshot; at: number } | null = null;
let inflight: Promise<Snapshot> | null = null;

async function getSnapshot(force: boolean): Promise<Snapshot> {
  if (cache) {
    const ttl = force || cache.snapshot.warnings?.length ? MIN_REFRESH_MS : TTL_MS;
    if (Date.now() - cache.at < ttl) return cache.snapshot;
  }
  if (!inflight) {
    inflight = gather(cache?.snapshot.repos ?? [])
      .then((snapshot) => {
        cache = { snapshot, at: Date.now() };
        return snapshot;
      })
      .finally(() => {
        inflight = null;
      });
  }
  try {
    return await inflight;
  } catch (err) {
    if (cache) return cache.snapshot; // stale beats broken
    throw err;
  }
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/api/repos", "http://localhost");
  const force = url.searchParams.get("refresh") === "1";
  try {
    const snapshot = await getSnapshot(force);
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": force || snapshot.warnings?.length
        ? "no-store"
        : "public, s-maxage=21600, stale-while-revalidate=86400",
    });
    res.end(JSON.stringify(snapshot));
  } catch (err) {
    res.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
    res.end(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Failed to gather GitHub data.",
      }),
    );
  }
}
