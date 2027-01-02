import { getCache } from "@vercel/functions";
import type { IncomingMessage, ServerResponse } from "node:http";
import { gather } from "./_lib/gather.js";
import type { Snapshot } from "../src/lib/types.js";

/**
 * GET /api/repos            -> cached snapshot
 * GET /api/repos?refresh=1  -> force regather (rate-guarded to once / 5 min)
 *
 * Plain Node req/res handler: works as a Vercel Node serverless function
 * and mounted directly by the local dev server (server/dev.ts).
 * Runtime Cache shares clean snapshots across warm instances and cold starts.
 */

const TTL_MS = 6 * 60 * 60 * 1000;
const MIN_REFRESH_MS = 5 * 60 * 1000;

const shared = getCache();
const key = "repos-clean-v1";
let clean: Snapshot | undefined;
let retryAt = 0;
let partial: Snapshot | undefined;
let inflight: Promise<Snapshot> | undefined;

function fallback(): Snapshot {
  if (!clean && partial) return partial;
  if (!clean) throw new Error("The index is temporarily unavailable. Please retry in five minutes.");
  return { ...clean, warnings: ["Refresh failed. Showing the last successful index."] };
}

async function refresh(force: boolean): Promise<Snapshot> {
  const saved = await shared.get(key).catch(console.error) as Snapshot | undefined;
  if (saved && (!clean || saved.asOf > clean.asOf)) {
    clean = saved;
    retryAt = 0;
  }
  if (Date.now() < retryAt) return fallback();
  const ttl = force ? MIN_REFRESH_MS : TTL_MS;
  if (!retryAt && clean && Date.now() - Date.parse(clean.asOf) < ttl) return clean;

  const next = await gather(clean?.repos ?? []).catch(console.error);
  if (!next || next.warnings?.length) {
    retryAt = Date.now() + MIN_REFRESH_MS;
    // Local development without a GitHub token always produces warnings.
    if (!clean && process.env.VERCEL_ENV !== "production") partial = next || undefined;
    return fallback();
  }
  retryAt = 0;
  partial = undefined;
  clean = next;
  await shared.set(key, next).catch(console.error);
  return next;
}

async function getSnapshot(force: boolean): Promise<Snapshot> {
  inflight ??= refresh(force).finally(() => {
    inflight = undefined;
  });
  return inflight;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? "/api/repos", "http://localhost");
  const force = url.searchParams.get("refresh") === "1";
  try {
    const snapshot = await getSnapshot(force);
    const remaining = Math.max(0, Math.floor((Date.parse(snapshot.asOf) + TTL_MS - Date.now()) / 1000));
    res.writeHead(200, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": force || snapshot.warnings?.length
        ? "no-store"
        : `public, s-maxage=${remaining}, stale-while-revalidate=86400`,
    });
    res.end(JSON.stringify(snapshot));
  } catch (err) {
    res.writeHead(503, {
      "Cache-Control": "no-store",
      "Content-Type": "application/json; charset=utf-8",
    });
    res.end(
      JSON.stringify({
        error: err instanceof Error ? err.message : "Failed to gather GitHub data.",
      }),
    );
  }
}
