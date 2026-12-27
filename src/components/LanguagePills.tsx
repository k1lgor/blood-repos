interface Props {
  languages: [string, number][];
  active: string;
  onSelect: (lang: string) => void;
}

export default function LanguagePills({ languages, active, onSelect }: Props) {
  return (
    <div className="filter-group">
      <h2>Languages</h2>
      {languages.slice(0, 8).map(([lang, n]) => (
        <button
          type="button"
          key={lang}
          aria-pressed={active === lang}
          onClick={() => onSelect(active === lang ? "" : lang)}
        >
          <span>{lang}</span>
          <span className="meter" aria-hidden="true">
            <span style={{ width: `${(100 * n) / languages[0][1]}%` }} />
          </span>
          <span className="count">{n}</span>
        </button>
      ))}
      <select aria-label="Filter by language" value={active} onChange={(e) => onSelect(e.target.value)}>
        <option value="">All languages</option>
        {active && !languages.some(([lang]) => lang === active) && (
          <option value={active}>{active} (0)</option>
        )}
        {languages.map(([lang, n]) => (
          <option key={lang} value={lang}>
            {lang} ({n})
          </option>
        ))}
      </select>
    </div>
  );
}
