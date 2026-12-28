import type { Repo } from "./types";

export type FilterKey =
  | "all" | "topic" | "pkg" | "ws" | "topicPlus" | "written" | "code";
export type SortKey =
  | "stars" | "forks" | "watchers" | "issues" | "size" | "starsForks"
  | "pushed" | "updated" | "created" | "name" | "owner";
export type SortDir = "asc" | "desc";

export interface FilterDef {
  key: FilterKey;
  label: string;
  test: (r: Repo) => boolean;
}

export const FILTERS: FilterDef[] = [
  { key: "all", label: "All", test: () => true },
  { key: "topic", label: "Blood topic", test: (r) => r.inTopicBlood },
  { key: "pkg", label: "Packages", test: (r) => r.hasPackageBlood },
  { key: "ws", label: "Workspaces", test: (r) => r.hasWorkspaceBlood },
  {
    key: "topicPlus",
    label: "Topic + manifest",
    test: (r) => r.inTopicBlood && (r.hasPackageBlood || r.hasWorkspaceBlood),
  },
  {
    key: "written",
    label: "Written in Blood",
    test: (r) => r.sources.includes("written-in-blood"),
  },
  {
    key: "code",
    label: "Blood code",
    test: (r) =>
      !!r.hasSubdirPackageBlood ||
      !!r.hasSubdirWorkspaceBlood ||
      (r.bloodFileCount ?? 0) > 0,
  },
];

export interface SortDef {
  key: SortKey;
  label: string;
  text?: boolean;
  val: (r: Repo) => number | string;
}

export const SORTS: SortDef[] = [
  { key: "stars", label: "Stars", val: (r) => r.stars },
  { key: "pushed", label: "Recently pushed", val: (r) => Date.parse(r.pushedAt) || 0 },
  { key: "created", label: "Newest created", val: (r) => Date.parse(r.createdAt) || 0 },
  { key: "forks", label: "Forks", val: (r) => r.forks },
  { key: "watchers", label: "Watchers", val: (r) => r.watchers },
  { key: "issues", label: "Open issues", val: (r) => r.openIssues },
  { key: "size", label: "Repo size", val: (r) => r.sizeKb ?? 0 },
  { key: "starsForks", label: "Stars + forks", val: (r) => r.stars + r.forks },
  { key: "updated", label: "Recently updated", val: (r) => Date.parse(r.updatedAt) || 0 },
  { key: "name", label: "Name A–Z", text: true, val: (r) => r.name.toLowerCase() },
  { key: "owner", label: "Owner A–Z", text: true, val: (r) => r.owner.toLowerCase() },
];

export const QUICK_SORTS: { key: SortKey; label: string }[] = [
  { key: "stars", label: "Stars" },
  { key: "pushed", label: "Pushed" },
  { key: "created", label: "Newest" },
  { key: "forks", label: "Forks" },
];

export interface ViewOptions {
  filter: FilterKey;
  sortKey: SortKey;
  dir: SortDir;
  search: string;
  lang: string;
  minStars: number;
  hideForks: boolean;
  hideArchived: boolean;
}

export function matchesSearch(r: Repo, q: string): boolean {
  if (!q.trim()) return true;
  const hay = [
    r.name, r.owner, r.fullName, r.description, ...r.topics, ...r.workspaceMembers,
  ].join(" ").toLowerCase();
  return q.toLowerCase().split(/\s+/).every((term) => hay.includes(term));
}

export function filterRepos(repos: Repo[], opts: ViewOptions): Repo[] {
  const f = FILTERS.find((x) => x.key === opts.filter) ?? FILTERS[0];
  return repos.filter(
    (r) =>
      f.test(r) &&
      (!opts.lang || r.language === opts.lang) &&
      r.stars >= opts.minStars &&
      (!opts.hideForks || !r.fork) &&
      (!opts.hideArchived || !r.archived) &&
      matchesSearch(r, opts.search),
  );
}

export function filterAndSort(repos: Repo[], opts: ViewOptions): Repo[] {
  const list = filterRepos(repos, opts);
  const sort = SORTS.find((s) => s.key === opts.sortKey) ?? SORTS[0];
  const dirMul = opts.dir === "asc" ? 1 : -1;
  list.sort((a, b) => {
    const va = sort.val(a);
    const vb = sort.val(b);
    let cmp = sort.text
      ? String(va).localeCompare(String(vb))
      : (va as number) - (vb as number);
    if (cmp === 0) cmp = b.stars - a.stars || a.fullName.localeCompare(b.fullName);
    return cmp * dirMul;
  });
  return list;
}

export function languageCounts(repos: Repo[]): [string, number][] {
  const counts = new Map<string, number>();
  for (const r of repos) {
    if (r.language) counts.set(r.language, (counts.get(r.language) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

export function filterCounts(repos: Repo[]): Record<FilterKey, number> {
  const out = {} as Record<FilterKey, number>;
  for (const f of FILTERS) out[f.key] = repos.filter(f.test).length;
  return out;
}
