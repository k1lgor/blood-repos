import type { Repo, Snapshot, Totals } from "../../src/lib/types.js";

import { nextRange, advance, type Range } from "./discovery.js";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface SearchQuery {
  q: string;
  sort: string;
  source: string;
  totalKey?: keyof Totals;
  maxPages?: number;
}

export function searchQueries(now = Date.now()): SearchQuery[] {
  const since = new Date(now - 2 * 86400e3).toISOString().slice(0, 10);
  return [
    { q: "topic:blood", sort: "stars", source: "topic:blood", totalKey: "topicBlood" },
    { q: 'topic:blood-lang "for Blood" in:description', sort: "stars", source: "phrase:for-blood" },
    { q: "topic:blood", sort: "forks", source: "topic:blood" },
    { q: "topic:blood", sort: "updated", source: "topic:blood" },
    { q: `topic:blood created:>=${since}`, sort: "updated", source: "topic:blood (new)" },
    { q: '"package.blood" in:readme', sort: "stars", source: "readme:package.blood", totalKey: "readmeMentions" },
    { q: '"package.blood" in:readme', sort: "updated", source: "readme:package.blood" },
    { q: '"workspace.blood" in:readme', sort: "stars", source: "readme:workspace.blood", totalKey: "workspaceReadmeMentions" },
    { q: '"workspace.blood" in:readme', sort: "updated", source: "readme:workspace.blood" },
    { q: "topic:blood-lang", sort: "stars", source: "topic:blood-lang", totalKey: "bloodLang" },
    { q: "topic:blood-language", sort: "stars", source: "topic:blood-language", totalKey: "bloodLanguage" },
  ];
}

export const TO_BLOOD_SOURCE = "phrase:to-blood";
export const IN_BLOOD_SOURCE = "phrase:in-blood";

export interface PhraseSearch {
  q: string;
  sort: string;
  source: string;
  totalKey: keyof Totals;
  maxPages: number;
}

/**
 * Phrase discovery plan. Page caps are the budget fix: "to Blood" pool
 * is ~378 (4 pages = full coverage, blood-anything is page 1) and
 * "in Blood" stars is capped at 4 pages (blood-glass is page 2; deeper
 * pages are overwhelmingly 0-star medical/metaphor noise that tree
 * verification then has to reject). The former "in Blood" updated slice
 * (10 more calls) is dropped — it did not contain blood-glass.
 */
export function phraseSearchPlan(): PhraseSearch[] {
  return [
    {
      q: '"to Blood" in:description',
      sort: "stars",
      source: TO_BLOOD_SOURCE,
      totalKey: "toBlood",
      maxPages: 4,
    },
    {
      q: '"in Blood" in:description',
      sort: "stars",
      source: IN_BLOOD_SOURCE,
      totalKey: "inBlood",
      maxPages: 4,
    },
  ];
}

export const SUBDIR_MANIFEST_SOURCE = "subdir-manifest";
export const BLOOD_FILES_SOURCE = "blood-files";

/** Common subdirectory names used to partition manifest code searches. */
export const PARTITION_DIRS = [
  "app", "apps", "examples", "example", "src", "packages", "crates", "lib",
  "libs", "core", "cmd", "internal", "tools", "demo", "demos",
  "tests", "benchmarks",
] as const;

/**
 * Partitions swept per refresh; the rest rotate in on later 6h slots.
 * Only 2: code search allows just 10 requests/min authenticated, so
 * partitions share a tight budget with the unpartitioned sweeps (see
 * sweepPlan). Full rotation over all dirs takes ~9 slots (~2 days);
 * carry-over keeps previously found repos in the meantime.
 */
export const PARTITIONS_PER_REFRESH = 2;
export const SLOT_MS = 6 * 60 * 60 * 1000;

/** Deterministic partition subset for a 6-hour slot; cycles all dirs. */
export function partitionDirsForSlot(slot: number): string[] {
  const start =
    ((slot * PARTITIONS_PER_REFRESH) % PARTITION_DIRS.length +
      PARTITION_DIRS.length) %
    PARTITION_DIRS.length;
  return Array.from(
    { length: PARTITIONS_PER_REFRESH },
    (_, i) => PARTITION_DIRS[(start + i) % PARTITION_DIRS.length],
  );
}

export interface SweepQuery {
  q: string;
  maxPages: number;
  /** Exact manifest basename to require, for filename: sweeps. */
  manifest?: string;
}

/**
 * Code-search sweeps for one refresh. Call budget: unpartitioned
 * 2+1+1 pages plus 2 dirs x 2 manifests x 1 page = at most 8
 * code-search calls, inside GitHub's 10/min authenticated code-search
 * limit (a separate, much tighter bucket than repository search's
 * 30/min) with headroom for a retry. Production evidence (2026-12-28):
 * the previous 25-call plan 403-ed ~10 sweep pages every refresh.
 * Sweeps are discovery only — tree verification proves .blood evidence
 * for phrase/topic candidates regardless — so shallow sweeps plus
 * rotation and carry-over lose little: partitions get 100 files per
 * slot and are covered over successive slots.
 */
export function sweepPlan(now = Date.now()): SweepQuery[] {
  const dirs = partitionDirsForSlot(Math.floor(now / SLOT_MS));
  const plan: SweepQuery[] = [
    { q: "filename:package.blood", maxPages: 2, manifest: "package.blood" },
    { q: "filename:workspace.blood", maxPages: 1, manifest: "workspace.blood" },
    { q: "extension:blood", maxPages: 1 },
  ];
  for (const dir of dirs) {
    plan.push({
      q: `filename:package.blood path:${dir}`,
      maxPages: 1,
      manifest: "package.blood",
    });
    plan.push({
      q: `filename:workspace.blood path:${dir}`,
      maxPages: 1,
      manifest: "workspace.blood",
    });
  }
  return plan;
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
    "User-Agent": "blood-repos-dashboard",
  };
  const token = process.env.GITHUB_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

function rateLimitMessage(res: Response): string {
  const reset = res.headers.get("x-ratelimit-reset");
  const retry = res.headers.get("retry-after");
  let when = "";
  if (reset) when = ` Resets at ${new Date(Number(reset) * 1000).toISOString()}.`;
  else if (retry) when = ` Retry in about ${retry}s.`;
  return `GitHub search rate limit hit.${when} Set GITHUB_TOKEN to raise the limit.`;
}

/** Staggers request starts so concurrent workers don't burst the search API. */
class Pacer {
  private next = 0;
  constructor(private readonly intervalMs: number) {}
  async wait(): Promise<void> {
    const now = Date.now();
    const start = Math.max(now, this.next);
    this.next = start + this.intervalMs;
    if (start > now) await sleep(start - now);
  }
}

async function runPool<T>(
  items: T[],
  concurrency: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  let idx = 0;
  async function worker() {
    while (idx < items.length) await fn(items[idx++]);
  }
  await Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, worker),
  );
}

type SearchResult =
  | { ok: true; total: number; items: any[] }
  | { ok: false; error: string };

async function fetchJsonSearch(url: string, attempt = 0): Promise<SearchResult> {
  let res: Response;
  try {
    res = await fetch(url, { headers: authHeaders() });
  } catch {
    return { ok: false, error: "Network error reaching GitHub search." };
  }
  if (res.status === 403 || res.status === 429) {
    if (attempt < 1) {
      const retryAfter = Number(res.headers.get("retry-after"));
      await sleep(Math.min(Math.max(retryAfter * 1000 || 2500, 1000), 5000));
      return fetchJsonSearch(url, attempt + 1);
    }
    return { ok: false, error: rateLimitMessage(res) };
  }
  if (!res.ok) {
    return { ok: false, error: `GitHub search failed (${res.status}).` };
  }
  const data: any = await res.json();
  if (data.incomplete_results || !Array.isArray(data.items)) {
    return { ok: false, error: "GitHub returned incomplete search results." };
  }
  return { ok: true, total: data.total_count ?? 0, items: data.items ?? [] };
}

async function fetchSearch(
  query: SearchQuery,
  pacer: Pacer,
  page = 1,
): Promise<SearchResult> {
  await pacer.wait();
  const url =
    "https://api.github.com/search/repositories?per_page=100&page=" +
    page +
    "&sort=" +
    encodeURIComponent(query.sort) +
    "&order=desc&q=" +
    encodeURIComponent(query.q);
  const r = await fetchJsonSearch(url);
  if (!r.ok) return { ok: false, error: `${r.error} (query: ${query.q})` };
  return r;
}

async function fetchCodeSearch(
  q: string,
  pacer: Pacer,
  page: number,
): Promise<SearchResult> {
  await pacer.wait();
  const url =
    "https://api.github.com/search/code?per_page=100&page=" +
    page +
    "&sort=indexed&order=desc&q=" +
    encodeURIComponent(q);
  const r = await fetchJsonSearch(url);
  if (!r.ok) return { ok: false, error: `${r.error} (code query: ${q})` };
  return r;
}

export function normalize(item: any, source: string): Repo {
  const topics: string[] = Array.isArray(item.topics) ? item.topics.slice(0, 10) : [];
  return {
    id: item.id,
    name: item.name,
    owner: item.owner?.login ?? String(item.full_name).split("/")[0],
    fullName: item.full_name,
    htmlUrl: item.html_url,
    description: (item.description ?? "").slice(0, 320),
    language: item.language ?? null,
    stars: item.stargazers_count ?? 0,
    forks: item.forks_count ?? 0,
    watchers: item.watchers_count ?? 0,
    openIssues: item.open_issues_count ?? 0,
    sizeKb: item.size ?? null,
    license: item.license?.spdx_id ?? item.license?.name ?? null,
    topics,
    inTopicBlood: topics.includes("blood"),
    fork: !!item.fork,
    archived: !!item.archived,
    createdAt: item.created_at,
    updatedAt: item.updated_at,
    pushedAt: item.pushed_at,
    sources: [source],
    hasPackageBlood: false,
    hasWorkspaceBlood: false,
    workspaceMembers: [],
    bloodFileCount: 0,
    hasSubdirPackageBlood: false,
    hasSubdirWorkspaceBlood: false,
  };
}

export function parseWorkspaceMembers(text: string): string[] {
  const m = /members\s*[:=]\s*\[([\s\S]*?)\]/.exec(text ?? "");
  if (!m) return [];
  const out: string[] = [];
  const re = /"([^"]+)"|'([^']+)'/g;
  let g: RegExpExecArray | null;
  while ((g = re.exec(m[1])) && out.length < 80) {
    const v = (g[1] ?? g[2] ?? "").trim();
    if (v && v.length <= 100 && /^[A-Za-z0-9._\-/*]+$/.test(v) && !out.includes(v)) {
      out.push(v);
    }
  }
  return out;
}

export interface BloodEvidence {
  bloodFileCount: number;
  hasSubdirPackageBlood: boolean;
  hasSubdirWorkspaceBlood: boolean;
}

export function emptyEvidence(): BloodEvidence {
  return {
    bloodFileCount: 0,
    hasSubdirPackageBlood: false,
    hasSubdirWorkspaceBlood: false,
  };
}

/**
 * Evidence from a list of file paths (git tree or code-search hits).
 * Subdir manifests need the exact basename below the root — code search
 * `filename:` substring-matches (e.g. `foo_workspace.blood`), so callers
 * must pass exact paths and this checks basenames exactly.
 */
export function evidenceFromPaths(paths: string[]): BloodEvidence {
  const ev = emptyEvidence();
  for (const path of paths) {
    if (!path.endsWith(".blood")) continue;
    ev.bloodFileCount++;
    const slash = path.lastIndexOf("/");
    if (slash < 0) continue;
    const base = path.slice(slash + 1);
    if (base === "package.blood") ev.hasSubdirPackageBlood = true;
    else if (base === "workspace.blood") ev.hasSubdirWorkspaceBlood = true;
  }
  return ev;
}

export function mergeEvidence(a: BloodEvidence, b: BloodEvidence): BloodEvidence {
  return {
    bloodFileCount: Math.max(a.bloodFileCount, b.bloodFileCount),
    hasSubdirPackageBlood: a.hasSubdirPackageBlood || b.hasSubdirPackageBlood,
    hasSubdirWorkspaceBlood:
      a.hasSubdirWorkspaceBlood || b.hasSubdirWorkspaceBlood,
  };
}

export function applyEvidence(repo: Repo, ev: BloodEvidence): void {
  repo.bloodFileCount = Math.max(repo.bloodFileCount ?? 0, ev.bloodFileCount);
  repo.hasSubdirPackageBlood = !!repo.hasSubdirPackageBlood || ev.hasSubdirPackageBlood;
  repo.hasSubdirWorkspaceBlood =
    !!repo.hasSubdirWorkspaceBlood || ev.hasSubdirWorkspaceBlood;
  if (
    (repo.hasSubdirPackageBlood || repo.hasSubdirWorkspaceBlood) &&
    !repo.sources.includes(SUBDIR_MANIFEST_SOURCE)
  ) {
    repo.sources.push(SUBDIR_MANIFEST_SOURCE);
  }
  if ((repo.bloodFileCount ?? 0) > 0 && !repo.sources.includes(BLOOD_FILES_SOURCE)) {
    repo.sources.push(BLOOD_FILES_SOURCE);
  }
}

/**
 * The keep rule: evidence only. Deliberately no star/fork/archived
 * filtering here. inTopicBlood and the "phrase:to-blood" /
 * "phrase:in-blood" sources are absent on purpose: topic and phrases
 * discover candidates, **\/package.blood, **\/workspace.blood or
 * **\/*.blood evidence keeps them. Topic-only false positives drop.
 */
export function isKept(r: Repo): boolean {
  return (
    r.hasPackageBlood ||
    r.hasWorkspaceBlood ||
    !!r.hasSubdirPackageBlood ||
    !!r.hasSubdirWorkspaceBlood ||
    (r.bloodFileCount ?? 0) > 0
  );
}

/** Root-only check. Returns true / false / null (inconclusive), or body for GET. */
async function checkManifest(
  fullName: string,
  file: string,
  wantBody: boolean,
  attempt = 0,
): Promise<boolean | null | { ok: true; text: string }> {
  const url = `https://raw.githubusercontent.com/${fullName}/HEAD/${file}`;
  let res: Response;
  try {
    res = await fetch(url, { method: wantBody ? "GET" : "HEAD" });
  } catch {
    if (attempt < 2) {
      await sleep(400 * (attempt + 1));
      return checkManifest(fullName, file, wantBody, attempt + 1);
    }
    return null;
  }
  if (res.status === 200) {
    if (!wantBody) return true;
    try {
      return { ok: true, text: await res.text() };
    } catch {
      return { ok: true, text: "" };
    }
  }
  if (res.status === 404) return false;
  if (attempt < 2) {
    await sleep(400 * (attempt + 1));
    return checkManifest(fullName, file, wantBody, attempt + 1);
  }
  return null;
}

/**
 * Recursive git-tree evidence. Null when inconclusive (empty repo, rate
 * limit, network) — callers fall back to sweep/previous evidence.
 * Truncated trees cannot disprove earlier evidence.
 */
async function fetchTreeEvidence(fullName: string): Promise<BloodEvidence | null> {
  let res: Response;
  try {
    res = await fetch(
      `https://api.github.com/repos/${fullName}/git/trees/HEAD?recursive=1`,
      { headers: authHeaders() },
    );
  } catch {
    return null;
  }
  if (!res.ok) return null;
  const data: any = await res.json().catch(() => null);
  if (!data || !Array.isArray(data.tree)) return null;
  const paths = data.tree
    .filter((e: any) => e?.type === "blob" && typeof e.path === "string")
    .map((e: any) => e.path as string);
  if (data.truncated) return null;
  return evidenceFromPaths(paths);
}

async function verifyAll(
  repos: Repo[],
  prevById: Map<number, Repo>,
  treeBudget: number,
  now: number,
): Promise<void> {
  await runPool(repos, 10, async (repo) => {
    const prev = prevById.get(repo.id);
    // Recheck unchanged projects weekly. A failed tree read leaves the
    // old deadline in place so the next run can try again.
    if (prev?.verifiedAt && prev.pushedAt === repo.pushedAt &&
        now - prev.verifiedAt < 7 * 86400_000) {
      repo.hasPackageBlood = prev.hasPackageBlood;
      repo.hasWorkspaceBlood = prev.hasWorkspaceBlood;
      repo.workspaceMembers = prev.workspaceMembers;
      repo.verifiedAt = prev.verifiedAt;
      applyEvidence(repo, {
        bloodFileCount: prev.bloodFileCount ?? 0,
        hasSubdirPackageBlood: !!prev.hasSubdirPackageBlood,
        hasSubdirWorkspaceBlood: !!prev.hasSubdirWorkspaceBlood,
      });
      return;
    }
    const pkg = await checkManifest(repo.fullName, "package.blood", false);
    repo.hasPackageBlood = pkg === null ? !!(prev && prev.hasPackageBlood) : (pkg as boolean);
    const ws = await checkManifest(repo.fullName, "workspace.blood", true);
    if (ws === null) {
      repo.hasWorkspaceBlood = !!(prev && prev.hasWorkspaceBlood);
      repo.workspaceMembers = prev?.workspaceMembers ?? [];
    } else if (ws === false) {
      repo.hasWorkspaceBlood = false;
      repo.workspaceMembers = [];
    } else {
      repo.hasWorkspaceBlood = true;
      repo.workspaceMembers = parseWorkspaceMembers((ws as { text: string }).text);
    }

    // A root manifest is itself a .blood file, so Blood-code evidence
    // exists even when sweeps/trees are skipped (no token).
    const rootManifests =
      (repo.hasPackageBlood ? 1 : 0) + (repo.hasWorkspaceBlood ? 1 : 0);
    if (rootManifests > 0) {
      applyEvidence(repo, {
        bloodFileCount: rootManifests,
        hasSubdirPackageBlood: false,
        hasSubdirWorkspaceBlood: false,
      });
    }

    const ev = treeBudget-- > 0 ? await fetchTreeEvidence(repo.fullName) : null;
    if (ev) {
      // A current complete tree supersedes stale code-search hits.
      repo.bloodFileCount = rootManifests;
      repo.hasSubdirPackageBlood = false;
      repo.hasSubdirWorkspaceBlood = false;
      repo.sources = repo.sources.filter((s) => s !== SUBDIR_MANIFEST_SOURCE && s !== BLOOD_FILES_SOURCE);
      applyEvidence(repo, ev);
      if (pkg !== null && ws !== null) repo.verifiedAt = now;
    } else if (prev) {
      applyEvidence(repo, {
        bloodFileCount: prev.bloodFileCount ?? 0,
        hasSubdirPackageBlood: !!prev.hasSubdirPackageBlood,
        hasSubdirWorkspaceBlood: !!prev.hasSubdirWorkspaceBlood,
      });
    }
  });
}

export async function gather(
  prevRepos: Repo[] = [],
  now = Date.now(),
  queue: Range[] = [],
): Promise<Snapshot> {
  if (!process.env.GITHUB_TOKEN) throw new Error("Publishing requires GITHUB_TOKEN");
  // At most 8 phrase + 11 fixed + 4 backfill searches (30/minute).
  // Code search has its own 10/minute quota, with 8 planned requests.
  const repoPacer = new Pacer(500);
  const codePacer = new Pacer(1800);
  const byId = new Map<number, Repo>();
  const totals: Totals = {};

  const addItem = (item: any, source: string) => {
    if (item.private) return;
    const existing = byId.get(item.id);
    if (existing) {
      if (!existing.sources.includes(source)) existing.sources.push(source);
      if ((item.topics ?? []).includes("blood")) existing.inTopicBlood = true;
    } else {
      byId.set(item.id, normalize(item, source));
    }
  };

  const searches: SearchQuery[] = [...phraseSearchPlan(), ...searchQueries(now)];
  const discovery = runPool(searches, 4, async (query) => {
    const pages = query.maxPages ?? 1;
    for (let page = 1; page <= pages; page++) {
      const result = await fetchSearch(query, repoPacer, page);
      if (!result.ok) throw new Error(result.error);
      if (query.totalKey) totals[query.totalKey] ??= result.total;
      for (const item of result.items) addItem(item, query.source);
      if (result.items.length < 100) break;
    }
  });

  const sweepEvidence = new Map<string, BloodEvidence>();
  const sweepFullNames = new Map<string, string>(); // lowercase -> canonical
  const sweeps = Promise.all(
    sweepPlan(now).map(async (sweep) => {
      for (let page = 1; page <= sweep.maxPages; page++) {
        const r = await fetchCodeSearch(sweep.q, codePacer, page);
        if (!r.ok) throw new Error(r.error);
        const pathsByRepo = new Map<string, string[]>();
        for (const item of r.items) {
          const fullName: string | undefined = item?.repository?.full_name;
          const path: string | undefined = item?.path;
          if (!fullName || !path || item.repository.private) continue;
          // filename: substring-matches; require exact manifest basenames
          // for the manifest sweeps.
          if (sweep.manifest) {
            if (path !== sweep.manifest && !path.endsWith("/" + sweep.manifest)) {
              continue;
            }
          }
          sweepFullNames.set(fullName.toLowerCase(), fullName);
          const list = pathsByRepo.get(fullName.toLowerCase()) ?? [];
          list.push(path);
          pathsByRepo.set(fullName.toLowerCase(), list);
        }
        for (const [key, paths] of pathsByRepo) {
          const ev = evidenceFromPaths(paths);
          // A sweep hit proves at least the files seen; count is a
          // lower bound until tree verification runs.
          sweepEvidence.set(
            key,
            mergeEvidence(sweepEvidence.get(key) ?? emptyEvidence(), ev),
          );
        }
        if (r.items.length < 100) break;
      }
    }),
  );

  await Promise.all([discovery, sweeps]);
  for (let i = 0; i < 4; i++) {
    const { range, q } = nextRange(queue, now);
    const result = await fetchSearch({ q, sort: "stars", source: range.query }, repoPacer, range.page);
    if (!result.ok) throw new Error(result.error);
    for (const item of result.items) addItem(item, "backfill:" + range.query);
    advance(queue, range, result.total);
  }
  const quota = await fetch("https://api.github.com/rate_limit", { headers: authHeaders() });
  const remaining = Number(quota.headers.get("x-ratelimit-remaining"));
  if (!quota.ok || !(remaining > 150)) throw new Error("Insufficient GitHub core quota");

  // Sweep-only repos have no metadata yet — fetch it.
  const knownFullNames = new Set(
    [...byId.values()].map((r) => r.fullName.toLowerCase()),
  );
  const sweepOnly = [...sweepFullNames.entries()]
    .filter(([key]) => !knownFullNames.has(key))
    .map(([, fullName]) => fullName)
    .slice(0, Math.floor((remaining - 150) / 3));
  await runPool(sweepOnly, 16, async (fullName) => {
    let res: Response;
    try {
      res = await fetch(`https://api.github.com/repos/${fullName}`, {
        headers: authHeaders(),
      });
    } catch {
      return;
    }
    if (!res.ok) return; // deleted/renamed since indexing — skip
    const item: any = await res.json().catch(() => null);
    if (!item?.id || !item?.full_name) return;
    const ev = sweepEvidence.get(fullName.toLowerCase());
    const source =
      ev && (ev.hasSubdirPackageBlood || ev.hasSubdirWorkspaceBlood)
        ? SUBDIR_MANIFEST_SOURCE
        : BLOOD_FILES_SOURCE;
    addItem(item, source);
  });

  // Apply sweep evidence to every candidate it covers.
  for (const repo of byId.values()) {
    const ev = sweepEvidence.get(repo.fullName.toLowerCase());
    if (ev) applyEvidence(repo, ev);
  }

  // Rotate through quiet repositories in publication order. Only a
  // confirmed deletion or a complete negative verification removes one.
  const quiet = prevRepos.filter((r) => !byId.has(r.id) && isKept(r));
  const retained = quiet.slice(100);
  await runPool(quiet.slice(0, 100), 6, async (prev) => {
    const res = await fetch(`https://api.github.com/repositories/${prev.id}`, {
      headers: authHeaders(),
    }).catch(() => null);
    if (res?.status === 404) return;
    const item: any = res?.ok ? await res.json().catch(() => null) : null;
    if (item?.private) return;
    if (!item || item.id !== prev.id || !item.full_name) {
      retained.push(prev);
      return;
    }
    addItem(item, prev.sources[0] ?? BLOOD_FILES_SOURCE);
    byId.get(prev.id)!.sources = [...prev.sources];
  });

  const candidates = [...byId.values()];
  const prevById = new Map(prevRepos.map((r) => [r.id, r]));
  // Give rotating pages first use of the tree quota. Root checks use
  // raw.githubusercontent.com and continue even on a small Actions quota.
  candidates.sort((a, b) => Number(b.sources.some((s) => s.startsWith("backfill:"))) -
    Number(a.sources.some((s) => s.startsWith("backfill:"))));
  await verifyAll(candidates, prevById, remaining - 150 - sweepOnly.length, now);

  const repos = [...retained, ...candidates.filter(isKept)];
  return {
    repos,
    totals,
    asOf: new Date().toISOString(),
  };
}
