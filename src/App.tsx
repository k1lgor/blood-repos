import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import BloodDrips from "./components/BloodDrips";
import Header from "./components/Header";
import StatStrip from "./components/StatStrip";
import LanguagePills from "./components/LanguagePills";
import Controls from "./components/Controls";
import RepoRow from "./components/RepoRow";
import Footer from "./components/Footer";
import type { Snapshot } from "./lib/types";
import {
  filterAndSort, filterCounts, languageCounts, SORTS,
  type SortKey, type ViewOptions,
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
  const counts = useMemo(() => filterCounts(repos), [repos]);
  const languages = useMemo(() => languageCounts(repos), [repos]);
  const starsInView = useMemo(() => view.reduce((sum, r) => sum + r.stars, 0), [view]);

  const patch = useCallback((p: Partial<ViewOptions>) => {
    setOptions((prev) => ({ ...prev, ...p }));
    setVisible(PAGE_SIZE);
  }, []);

  const setSort = useCallback(
    (key: SortKey) => {
      setOptions((prev) => {
        const def = SORTS.find((s) => s.key === key);
        return { ...prev, sortKey: key, dir: def?.text ? "asc" : "desc" };
      });
      setVisible(PAGE_SIZE);
    },
    [],
  );

  const clearFilters = useCallback(() => {
    setOptions((prev) => ({
      ...DEFAULT_OPTIONS,
      sortKey: prev.sortKey,
      dir: prev.dir,
    }));
    setVisible(PAGE_SIZE);
  }, []);

  const sortLabel = SORTS.find((s) => s.key === options.sortKey)?.label ?? options.sortKey;
  return (
    <div className="page">
      <BloodDrips />
      <main className="main-wrap">
      <Header asOf={snapshot?.asOf ?? null} loading={loading} onRefresh={() => void load(true)} />
      <StatStrip repos={repos} totals={snapshot?.totals ?? {}} starsInView={starsInView} />
      <LanguagePills
        languages={languages}
        active={options.lang}
        onSelect={(lang) => patch({ lang })}
      />
      <Controls
        options={options}
        counts={counts}
        languages={languages}
        onChange={patch}
        onSort={setSort}
      />
      <p className="status-line">
        Showing {fmtFull(Math.min(visible, view.length))} of {fmtFull(view.length)} matching
        {" · "}sorted by {sortLabel} ({options.dir === "asc" ? "low → high" : "high → low"})
      </p>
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
          {view
            .slice(0, visible)
            .map((repo, i) => (
              <RepoRow
                key={repo.id}
                repo={repo}
                rank={i + 1}
                onTopic={(topic) => patch({ search: topic })}
              />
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
            Show {PAGE_SIZE} more ({fmtFull(view.length - visible)} remaining)
          </button>
        </div>
      )}
      <Footer totals={snapshot?.totals ?? {}} />
      </main>
    </div>
  );
}
