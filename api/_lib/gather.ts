import type { Repo, Snapshot, Totals } from "../../src/lib/types.js";

/**
 * Server-side gather: same discovery as the Muse Space / single-file version.
 * 10 GitHub searches, dedupe by id, root-only manifest verification
 * (package.blood / workspace.blood in repo root — subdirectories are
 * deliberately NOT checked). Also include curated Blood projects.
 */

const curatedRepos = ["cmdr-chara/blood-anything", "cmdr-chara/blood-glass"];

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

type SearchResult =
  | { ok: true; total: number; items: any[] }
  | { ok: false; error: string };

async function fetchSearch(query: SearchQuery, attempt = 0): Promise<SearchResult> {
  const url =
    "https://api.github.com/search/repositories?per_page=100&sort=" +
    encodeURIComponent(query.sort) +
    "&order=desc&q=" +
    encodeURIComponent(query.q);
  let res: Response;
  try {
    res = await fetch(url, { headers: authHeaders() });
  } catch {
    return { ok: false, error: "Network error reaching GitHub search." };
  }
  if (res.status === 403 || res.status === 429) {
    if (attempt < 1) {
      await sleep(2500);
      return fetchSearch(query, attempt + 1);
    }
    return { ok: false, error: rateLimitMessage(res) };
  }
  if (!res.ok) {
    return { ok: false, error: `GitHub search failed (${res.status}) for ${query.q}` };
  }
  const data: any = await res.json();
  return { ok: true, total: data.total_count ?? 0, items: data.items ?? [] };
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

async function verifyAll(repos: Repo[], prevById: Map<number, Repo>): Promise<void> {
  let idx = 0;
  async function worker() {
    while (idx < repos.length) {
      const repo = repos[idx++];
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
    }
  }
  await Promise.all(Array.from({ length: Math.min(32, repos.length) }, worker));
}

async function addCuratedRepos(byId: Map<number, Repo>, warnings: string[]) {
  const byName = new Map([...byId.values()].map((repo) => [repo.fullName, repo]));
  for (const fullName of curatedRepos) {
    const existing = byName.get(fullName);
    if (existing) {
      existing.sources.push("curated");
      continue;
    }
    try {
      const res = await fetch(`https://api.github.com/repos/${fullName}`, {
        headers: authHeaders(),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) {
        warnings.push(`GitHub lookup failed (${res.status}) for ${fullName}.`);
        continue;
      }
      const item: any = await res.json();
      if (item.visibility !== "public" || item.full_name !== fullName) continue;
      byId.set(item.id, normalize(item, "curated"));
    } catch {
      warnings.push(`Could not load ${fullName} from GitHub.`);
    }
  }
}

export async function gather(prevRepos: Repo[] = []): Promise<Snapshot> {
  const paceMs = process.env.GITHUB_TOKEN ? 250 : 1200;
  const queries = searchQueries();
  const byId = new Map<number, Repo>();
  const totals: Totals = {};
  const warnings: string[] = [];
  let succeeded = 0;

  for (let i = 0; i < queries.length; i++) {
    if (i > 0) await sleep(paceMs);
    const r = await fetchSearch(queries[i]);
    if (!r.ok) {
      warnings.push(r.error);
      continue;
    }
    succeeded++;
    if (queries[i].totalKey && totals[queries[i].totalKey!] == null) {
      totals[queries[i].totalKey!] = r.total;
    }
    for (const item of r.items) {
      if (item.private) continue;
      const existing = byId.get(item.id);
      if (existing) {
        if (!existing.sources.includes(queries[i].source)) {
          existing.sources.push(queries[i].source);
        }
        if ((item.topics ?? []).includes("blood")) existing.inTopicBlood = true;
      } else {
        byId.set(item.id, normalize(item, queries[i].source));
      }
    }
  }

  if (!succeeded) {
    throw new Error(warnings[0] ?? "All GitHub searches failed.");
  }

  await addCuratedRepos(byId, warnings);
  const candidates = [...byId.values()];
  const prevById = new Map(prevRepos.map((r) => [r.id, r]));
  await verifyAll(candidates, prevById);

  const repos = candidates.filter(
    (r) => r.inTopicBlood || r.hasPackageBlood || r.hasWorkspaceBlood || r.sources.includes("curated"),
  );
  return {
    repos,
    totals,
    asOf: new Date().toISOString(),
    ...(warnings.length ? { warnings } : {}),
  };
}
