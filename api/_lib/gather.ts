import type { Repo, Snapshot, Totals } from "../../src/lib/types.js";

/**
 * Server-side gather.
 *
 * Discovery:
 *  - 10 repository searches (topic:blood x4 sorts, README manifest mentions
 *    x4, topic:blood-lang, topic:blood-language), top 100 each;
 *  - `"written in Blood" in:description` repository search, paginated
 *    (stars + updated sorts, up to 10 pages of 100 each);
 *  - code-search recency sweeps (auth only): `filename:package.blood`,
 *    `filename:workspace.blood`, `extension:blood`, most-recently-indexed
 *    first, up to 10 pages of 100 each (GitHub caps search at 1,000
 *    results, so these sweeps see recent files, not a full census).
 *
 * Verification: root-only manifest checks (package.blood / workspace.blood
 * in repo root — that badge stays root-only on purpose) plus, when a token
 * is set, a recursive git-tree check per candidate for subdirectory
 * manifests and .blood files. Sweep evidence and tree evidence are merged;
 * either one proves presence.
 *
 * Keep rule: blood topic OR root manifest OR "written in Blood" description
 * OR subdirectory manifest OR any .blood file. No star floor — a brand-new
 * 0-star Blood repo matches on any of these signals.
 */

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface SearchQuery {
  q: string;
  sort: string;
  source: string;
  totalKey?: keyof Totals;
}

export function searchQueries(now = Date.now()): SearchQuery[] {
  const since = new Date(now - 180 * 86400e3).toISOString().slice(0, 10);
  return [
    { q: "topic:blood", sort: "stars", source: "topic:blood", totalKey: "topicBlood" },
    { q: "topic:blood", sort: "forks", source: "topic:blood" },
    { q: "topic:blood", sort: "updated", source: "topic:blood" },
    { q: `topic:blood created:>=${since}`, sort: "created", source: "topic:blood (new)" },
    { q: '"package.blood" in:readme', sort: "stars", source: "readme:package.blood", totalKey: "readmeMentions" },
    { q: '"package.blood" in:readme', sort: "updated", source: "readme:package.blood" },
    { q: '"workspace.blood" in:readme', sort: "stars", source: "readme:workspace.blood", totalKey: "workspaceReadmeMentions" },
    { q: '"workspace.blood" in:readme', sort: "updated", source: "readme:workspace.blood" },
    { q: "topic:blood-lang", sort: "stars", source: "topic:blood-lang", totalKey: "bloodLang" },
    { q: "topic:blood-language", sort: "stars", source: "topic:blood-language", totalKey: "bloodLanguage" },
  ];
}

export const WRITTEN_IN_BLOOD_SOURCE = "written-in-blood";
export const SUBDIR_MANIFEST_SOURCE = "subdir-manifest";
export const BLOOD_FILES_SOURCE = "blood-files";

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

/** The keep rule. Deliberately no star/fork/archived filtering here. */
export function isKept(r: Repo): boolean {
  return (
    r.inTopicBlood ||
    r.hasPackageBlood ||
    r.hasWorkspaceBlood ||
    r.sources.includes(WRITTEN_IN_BLOOD_SOURCE) ||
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
 * Truncated trees (very large repos) yield a lower-bound count.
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
  return evidenceFromPaths(paths);
}

async function verifyAll(
  repos: Repo[],
  prevById: Map<number, Repo>,
  useTrees: boolean,
): Promise<void> {
  await runPool(repos, 32, async (repo) => {
    const prev = prevById.get(repo.id);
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

    // .blood / subdir-manifest evidence: reuse the previous snapshot's
    // verdict when the repo hasn't been pushed to since, else check the
    // tree. Sweep evidence already applied to the repo is merged either way.
    if (
      prev &&
      prev.pushedAt === repo.pushedAt &&
      prev.bloodFileCount != null
    ) {
      applyEvidence(repo, {
        bloodFileCount: prev.bloodFileCount,
        hasSubdirPackageBlood: !!prev.hasSubdirPackageBlood,
        hasSubdirWorkspaceBlood: !!prev.hasSubdirWorkspaceBlood,
      });
    } else if (useTrees) {
      const ev = await fetchTreeEvidence(repo.fullName);
      if (ev) applyEvidence(repo, ev);
      else if (prev) {
        applyEvidence(repo, {
          bloodFileCount: prev.bloodFileCount ?? 0,
          hasSubdirPackageBlood: !!prev.hasSubdirPackageBlood,
          hasSubdirWorkspaceBlood: !!prev.hasSubdirWorkspaceBlood,
        });
      }
    }
  });
}

export async function gather(prevRepos: Repo[] = []): Promise<Snapshot> {
  const hasToken = !!process.env.GITHUB_TOKEN;
  const repoPacer = new Pacer(hasToken ? 250 : 1200);
  // Code search has a tighter rate limit than repository search.
  const codePacer = new Pacer(600);
  const byId = new Map<number, Repo>();
  const totals: Totals = {};
  const warnings: string[] = [];
  let succeeded = 0;

  const addItem = (item: any, source: string) => {
    const existing = byId.get(item.id);
    if (existing) {
      if (!existing.sources.includes(source)) existing.sources.push(source);
      if ((item.topics ?? []).includes("blood")) existing.inTopicBlood = true;
    } else {
      byId.set(item.id, normalize(item, source));
    }
  };

  // Phase 1: the original 10 repository searches (top 100 each).
  await runPool(searchQueries(), 4, async (query) => {
    const r = await fetchSearch(query, repoPacer);
    if (!r.ok) {
      warnings.push(r.error);
      return;
    }
    succeeded++;
    if (query.totalKey && totals[query.totalKey] == null) {
      totals[query.totalKey] = r.total;
    }
    for (const item of r.items) addItem(item, query.source);
  });

  // Phase 2: "written in Blood" in description, paginated. Pool is ~1.2k,
  // so stars + updated slices of up to 1,000 each cover nearly all of it,
  // including brand-new 0-star repos via the updated slice.
  let writtenFailures = 0;
  await Promise.all(
    ["stars", "updated"].map(async (sort) => {
      for (let page = 1; page <= 10; page++) {
        const r = await fetchSearch(
          {
            q: '"written in Blood" in:description',
            sort,
            source: WRITTEN_IN_BLOOD_SOURCE,
          },
          repoPacer,
          page,
        );
        if (!r.ok) {
          writtenFailures++;
          if (writtenFailures === 1) warnings.push(r.error);
          break;
        }
        succeeded++;
        if (totals.writtenInBlood == null) totals.writtenInBlood = r.total;
        for (const item of r.items) addItem(item, WRITTEN_IN_BLOOD_SOURCE);
        if (r.items.length < 100) break;
      }
    }),
  );
  if (writtenFailures > 1) {
    warnings.push(
      `"written in Blood" search: ${writtenFailures} page fetches failed; results may be partial.`,
    );
  }

  // Phase 3: code-search recency sweeps for subdir manifests / .blood
  // files. Code search requires authentication; without a token this phase
  // (and tree verification) is skipped and the other signals still apply.
  const sweepEvidence = new Map<string, BloodEvidence>();
  const sweepFullNames = new Map<string, string>(); // lowercase -> canonical
  if (!hasToken) {
    warnings.push(
      "GITHUB_TOKEN not set: skipping code-search sweeps and git-tree verification (subdir manifests / .blood files).",
    );
  } else {
    const sweeps = [
      "filename:package.blood",
      "filename:workspace.blood",
      "extension:blood",
    ];
    let sweepFailures = 0;
    await Promise.all(
      sweeps.map(async (q) => {
        for (let page = 1; page <= 10; page++) {
          const r = await fetchCodeSearch(q, codePacer, page);
          if (!r.ok) {
            sweepFailures++;
            if (sweepFailures === 1) warnings.push(r.error);
            break;
          }
          succeeded++;
          const pathsByRepo = new Map<string, string[]>();
          for (const item of r.items) {
            const fullName: string | undefined = item?.repository?.full_name;
            const path: string | undefined = item?.path;
            if (!fullName || !path) continue;
            // filename: substring-matches; require exact manifest basenames
            // for the manifest sweeps.
            if (q.startsWith("filename:")) {
              const want = q.slice("filename:".length);
              if (path !== want && !path.endsWith("/" + want)) continue;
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
    if (sweepFailures > 1) {
      warnings.push(
        `Code-search sweeps: ${sweepFailures} page fetches failed; subdir/.blood discovery may be partial.`,
      );
    }
  }

  if (!succeeded) {
    throw new Error(warnings[0] ?? "All GitHub searches failed.");
  }

  // Phase 4: sweep-only repos have no metadata yet — fetch it.
  const knownFullNames = new Set(
    [...byId.values()].map((r) => r.fullName.toLowerCase()),
  );
  const sweepOnly = [...sweepFullNames.entries()]
    .filter(([key]) => !knownFullNames.has(key))
    .map(([, fullName]) => fullName);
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

  const candidates = [...byId.values()];
  const prevById = new Map(prevRepos.map((r) => [r.id, r]));
  await verifyAll(candidates, prevById, hasToken);

  const repos = candidates.filter(isKept);
  return {
    repos,
    totals,
    asOf: new Date().toISOString(),
    ...(warnings.length ? { warnings } : {}),
  };
}
