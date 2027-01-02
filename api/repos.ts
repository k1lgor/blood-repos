import type { IncomingMessage, ServerResponse } from "node:http";
import type { Snapshot } from "../src/lib/types.js";
import seed from "../registry/index.json" with { type: "json" };

const url = "https://raw.githubusercontent.com/k1lgor/blood-repos/blood-index/index.json";
let latest: Snapshot = seed;

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  const refresh = new URL(req.url ?? "/", "http://localhost").searchParams.get("refresh") === "1";
  let snapshot = latest;
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`Registry returned ${response.status}`);
    const data = await response.json() as Snapshot;
    if (!Array.isArray(data.repos) || !data.repos.length || data.warnings?.length ||
        !Number.isFinite(Date.parse(data.asOf))) throw new Error("Invalid registry");
    if (data.asOf > latest.asOf) latest = data;
    snapshot = latest;
  } catch (error) {
    console.error(error);
    snapshot = { ...latest, warnings: ["Registry unavailable. Showing a saved index."] };
  }
  res.writeHead(200, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": refresh || snapshot.warnings
      ? "no-store"
      : "public, s-maxage=300, stale-while-revalidate=3600",
  });
  res.end(JSON.stringify(snapshot));
}
