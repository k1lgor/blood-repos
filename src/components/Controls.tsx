import { useRef, useState, type RefObject } from "react";
import {
  ArrowDownWideNarrow,
  ArrowUpNarrowWide,
  BookMarked,
  Boxes,
  Check,
  ListFilter,
  Package,
  Search,
  ShieldCheck,
  Tag,
} from "lucide-react";
import {
  FILTERS,
  QUICK_SORTS,
  SORTS,
  type FilterKey,
  type SortKey,
  type ViewOptions,
} from "../lib/filtering";
import { fmtFull } from "../lib/format";
import LanguagePills from "./LanguagePills";

interface Props {
  search: RefObject<HTMLInputElement | null>;
  options: ViewOptions;
  counts: Record<FilterKey, number>;
  languages: [string, number][];
  onChange: (patch: Partial<ViewOptions>) => void;
  onSort: (key: SortKey) => void;
  onClear: () => void;
  matches: number;
}

const icons = { all: BookMarked, topic: Tag, pkg: Package, ws: Boxes, topicPlus: ShieldCheck };

export default function Controls({
  search,
  options,
  counts,
  languages,
  onChange,
  onSort,
  onClear,
  matches,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  function closeFilters() {
    setExpanded(false);
    toggle.current?.focus();
  }
  const ascending = options.dir === "asc";
  const filtered =
    options.filter !== "all" ||
    options.lang ||
    options.minStars > 0 ||
    options.hideForks ||
    !options.hideArchived;

  return (
    <>
      <div className="toolbar">
        <label className="search">
          <Search size={19} />
          <input
            ref={search}
            type="search"
            placeholder="Search repos, owners, topics…"
            aria-label="Search repositories"
            value={options.search}
            onChange={(e) => onChange({ search: e.target.value })}
          />
        </label>
        <button
          type="button"
          ref={toggle}
          className="filter-toggle"
          aria-controls="filters"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <ListFilter size={17} /> Filters {filtered && <Check size={16} />}
        </button>
        <div className="sort">
          <select
            aria-label="Sort by"
            value={options.sortKey}
            onChange={(e) => onSort(e.target.value as SortKey)}
          >
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            title={ascending ? "Sort descending" : "Sort ascending"}
            aria-label={ascending ? "Sort descending" : "Sort ascending"}
            onClick={() => onChange({ dir: ascending ? "desc" : "asc" })}
          >
            {ascending ? <ArrowUpNarrowWide size={18} /> : <ArrowDownWideNarrow size={18} />}
          </button>
        </div>
      </div>

      <aside
        id="filters"
        className={expanded ? "expanded" : ""}
        aria-label="Filters"
        onKeyDown={(event) => {
          if (expanded && event.key === "Escape") closeFilters();
        }}
      >
        <div className="filter-group">
          <h2>Repositories</h2>
          {FILTERS.map(({ key, label }) => {
            const Icon = icons[key];
            return (
              <button
                type="button"
                key={key}
                aria-pressed={options.filter === key}
                onClick={() => onChange({ filter: key })}
              >
                <Icon size={17} /> {label} <span className="count">{fmtFull(counts[key])}</span>
              </button>
            );
          })}
        </div>
        <LanguagePills
          languages={languages}
          active={options.lang}
          onSelect={(lang) => onChange({ lang })}
        />
        <div className="filter-group settings">
          <label>
            Minimum stars
            <select
              value={options.minStars}
              onChange={(e) => onChange({ minStars: Number(e.target.value) })}
            >
              <option value="0">Any</option>
              {[10, 50, 100, 1000, 10000].map((n) => (
                <option value={n} key={n}>
                  {fmtFull(n)}+
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={options.hideForks}
              onChange={(e) => onChange({ hideForks: e.target.checked })}
            />{" "}
            Hide forks
          </label>
          <label>
            <input
              type="checkbox"
              checked={options.hideArchived}
              onChange={(e) => onChange({ hideArchived: e.target.checked })}
            />{" "}
            Hide archived
          </label>
        </div>
        <button className="apply" type="button" onClick={closeFilters}>
          Show results ({fmtFull(matches)})
        </button>
      </aside>

      <div className="sorts">
        <div role="group" aria-label="Quick sorts">
          {QUICK_SORTS.map((q) => (
            <button
              type="button"
              key={q.key}
              aria-pressed={options.sortKey === q.key && !ascending}
              onClick={() => onSort(q.key)}
            >
              {q.label}
            </button>
          ))}
        </div>
        <span role="status">
          {fmtFull(matches)} {matches === 1 ? "result" : "results"}
        </span>
        {(filtered || options.search) && (
          <button className="reset" type="button" onClick={onClear}>
            Clear filters
          </button>
        )}
      </div>
    </>
  );
}
