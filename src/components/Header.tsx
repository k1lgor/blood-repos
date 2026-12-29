import { RefreshCw } from "lucide-react";
import { relTime } from "../lib/format";
import type { Repo } from "../lib/types";
import StatStrip from "./StatStrip";

interface Props {
  asOf: string | null;
  loading: boolean;
  onRefresh: () => void;
  repos: Repo[];
}

export default function Header({ asOf, loading, onRefresh, repos }: Props) {
  return (
    <header className="wrap">
      <nav aria-label="Project links">
        <a href="https://blood-lang.org/">blood-lang.org ↗</a>
        <a href="https://github.com/k1lgor/blood-repos">github ↗</a>
      </nav>
      <h1>Blood Repos</h1>
      <StatStrip repos={repos} pending={!asOf} />
      <div className="update">
        {asOf && (
          <time dateTime={asOf} title={new Date(asOf).toLocaleString()}>
            updated {relTime(asOf)}
          </time>
        )}
        <button type="button" onClick={onRefresh} disabled={loading}>
          <RefreshCw size={14} className={loading ? "spin" : ""} />
          {loading ? "refreshing…" : "refresh"}
        </button>
      </div>
    </header>
  );
}
