import {
  FILTERS, QUICK_SORTS, SORTS,
  type FilterKey, type SortKey, type ViewOptions,
} from "../lib/filtering";
import { fmtFull } from "../lib/format";

interface Props {
  options: ViewOptions;
  counts: Record<FilterKey, number>;
  languages: [string, number][];
  onChange: (patch: Partial<ViewOptions>) => void;
  onSort: (key: SortKey) => void;
}

export default function Controls({ options, counts, languages, onChange, onSort }: Props) {
  const dir = options.dir;
  return (
    <div className="controls">
      <div className="chips" role="group" aria-label="Repo set filter">
        {FILTERS.map((f) => (
          <button
            type="button"
            key={f.key}
            className={`chip${options.filter === f.key ? " active" : ""}`}
            onClick={() => onChange({ filter: f.key })}
          >
            {f.label} ({fmtFull(counts[f.key])})
          </button>
        ))}
      </div>
      <div className="control-row">
        <label htmlFor="sortSelect">Sort by</label>
        <select
          id="sortSelect"
          value={options.sortKey}
          onChange={(e) => onSort(e.target.value as SortKey)}
        >
          {SORTS.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
        <button
          type="button"
          className="dir-btn"
          title="Toggle sort direction"
          onClick={() => onChange({ dir: dir === "asc" ? "desc" : "asc" })}
        >
          {dir === "asc" ? "↑ low → high" : "↓ high → low"}
        </button>
        {QUICK_SORTS.map((q) => (
          <button
            type="button"
            key={q.key}
            className={`quick-btn${options.sortKey === q.key ? " active" : ""}`}
            onClick={() => onSort(q.key)}
          >
            {q.label}
          </button>
        ))}
      </div>
      <div className="control-row">
        <input
          type="search"
          placeholder="Search name, description, topic…"
          aria-label="Search repos"
          value={options.search}
          onChange={(e) => onChange({ search: e.target.value })}
        />
        <label htmlFor="langSelect">Language</label>
        <select
          id="langSelect"
          value={options.lang}
          onChange={(e) => onChange({ lang: e.target.value })}
        >
          <option value="">All languages</option>
          {languages.map(([lang, n]) => (
            <option key={lang} value={lang}>{lang} ({n})</option>
          ))}
        </select>
        <label htmlFor="minStarsSelect">Min ★</label>
        <select
          id="minStarsSelect"
          value={options.minStars}
          onChange={(e) => onChange({ minStars: Number(e.target.value) || 0 })}
        >
          <option value="0">any</option>
          <option value="10">10+</option>
          <option value="50">50+</option>
          <option value="100">100+</option>
          <option value="1000">1k+</option>
          <option value="10000">10k+</option>
        </select>
        <label className="check">
          <input
            type="checkbox"
            checked={options.hideForks}
            onChange={(e) => onChange({ hideForks: e.target.checked })}
          />
          Hide forks
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={options.hideArchived}
            onChange={(e) => onChange({ hideArchived: e.target.checked })}
          />
          Hide archived
        </label>
      </div>
    </div>
  );
}
