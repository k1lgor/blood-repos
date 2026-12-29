import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Header from "./components/Header";
import Controls from "./components/Controls";
import RepoRow from "./components/RepoRow";
import Footer from "./components/Footer";
import type { Snapshot } from "./lib/types";
import {
  filterAndSort,
  filterCounts,
  filterRepos,
  languageCounts,
  SORTS,
  type SortKey,
  type ViewOptions,
} from "./lib/filtering";
import { fmtFull } from "./lib/format";

const PAGE_SIZE = 60;

const DEFAULT_OPTIONS: ViewOptions = {
  filter: "all",
  sortKey: "stars",
  dir: "desc",
  search: "",
  lang: "",
  minStars: 0,
  hideForks: false,
  hideArchived: true,
};

export default function App() {
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [options, setOptions] = useState<ViewOptions>(DEFAULT_OPTIONS);
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState("");
  const hasData = useRef(false);

  const load = useCallback(async (force: boolean) => {
    setLoading(true);
    try {
      const res = await fetch(force ? "/api/repos?refresh=1" : "/api/repos");
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || !Array.isArray(data.repos)) {
        throw new Error(data?.error ?? `Request failed (${res.status})`);
      }
      setSnapshot(data as Snapshot);
      hasData.current = true;
      setBanner(
        data.warnings?.length
          ? `Partial refresh: some searches failed (${data.warnings[0]}) — showing everything that did come back.`
          : "",
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Unexpected error.";
      setBanner(
        hasData.current
          ? `Refresh failed — showing the previous data. ${msg}`
          : `Couldn't load data. ${msg}`,
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const repos = snapshot?.repos ?? [];
  const view = useMemo(() => filterAndSort(repos, options), [repos, options]);
  // Each count previews the results of selecting that filter.
  const counts = useMemo(
    () => filterCounts(filterRepos(repos, { ...options, filter: "all" })),
    [repos, options],
  );
  const languages = useMemo(
    () => languageCounts(filterRepos(repos, { ...options, lang: "" })),
    [repos, options],
  );

  const patch = useCallback((p: Partial<ViewOptions>) => {
    setOptions((prev) => ({ ...prev, ...p }));
    setVisible(PAGE_SIZE);
  }, []);

  const setSort = useCallback((key: SortKey) => {
    setOptions((prev) => {
      const def = SORTS.find((s) => s.key === key);
      return { ...prev, sortKey: key, dir: def?.text ? "asc" : "desc" };
    });
    setVisible(PAGE_SIZE);
  }, []);

  const clearFilters = useCallback(() => {
    setOptions((prev) => ({
      ...DEFAULT_OPTIONS,
      sortKey: prev.sortKey,
      dir: prev.dir,
    }));
    setVisible(PAGE_SIZE);
  }, []);

  const search = useRef<HTMLInputElement>(null);

  const selectTopic = useCallback((topic: string) => {
    patch({ search: topic });
    search.current?.focus();
  }, [patch]);

  return (
    <>
      <Header
        asOf={snapshot?.asOf ?? null}
        loading={loading}
        onRefresh={() => void load(true)}
        repos={view}
      />
      <main className="wrap dashboard">
        <Controls
          search={search}
          options={options}
          counts={counts}
          languages={languages}
          onChange={patch}
          onSort={setSort}
          onClear={clearFilters}
          matches={view.length}
        />
        <section className="results" aria-label="Repository results" aria-busy={loading}>
          {banner && (
            <div className="banner" role="alert">
              {banner}
            </div>
          )}
          {!snapshot && !loading ? (
            <div className="empty">
              <h2>No repos loaded</h2>
              <p>The API couldn't be reached. Wait a minute and hit Refresh.</p>
            </div>
          ) : !snapshot ? (
            <div className="empty">
              <h2>Gathering…</h2>
              <p>Searching GitHub and verifying root manifests. First load can take a bit.</p>
            </div>
          ) : view.length === 0 ? (
            <div className="empty">
              <h2>Nothing matches</h2>
              <p>No stored repo fits the current filter, search and toggles.</p>
              <button type="button" onClick={clearFilters}>
                Clear filters
              </button>
            </div>
          ) : (
            <ol className="rows">
              {view.slice(0, visible).map((repo, index) => (
                <RepoRow key={repo.id} repo={repo} rank={index + 1} onTopic={selectTopic} />
              ))}
            </ol>
          )}
          {view.length > visible && (
            <div className="more-wrap">
              <button
                type="button"
                className="more-btn"
                onClick={() => setVisible((v) => v + PAGE_SIZE)}
              >
                Show {Math.min(PAGE_SIZE, view.length - visible)} more ({fmtFull(view.length - visible)}{" "}
                remaining)
              </button>
            </div>
          )}
        </section>
      </main>
      <details className="wrap sources">
        <summary>How repositories are indexed</summary>
        {snapshot && (
          <p>
            {fmtFull(repos.length)} repositories indexed.{" "}
            <a href="https://github.com/topics/blood" target="_blank" rel="noopener">
              View the Blood topic on GitHub
            </a>
          </p>
        )}
        <Footer totals={snapshot?.totals ?? {}} />
      </details>
    </>
  );
}
