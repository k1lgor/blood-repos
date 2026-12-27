import { langColor } from "../lib/format";

interface Props {
  languages: [string, number][];
  active: string;
  onSelect: (lang: string) => void;
}

export default function LanguagePills({ languages, active, onSelect }: Props) {
  return (
    <nav className="lang-pills" aria-label="Top languages">
      {languages.slice(0, 8).map(([lang, n]) => (
        <button
          type="button"
          key={lang}
          className={`lang-pill${active === lang ? " active" : ""}`}
          onClick={() => onSelect(active === lang ? "" : lang)}
        >
          <span className="dot" style={{ background: langColor(lang) }} />
          {lang} · {n}
        </button>
      ))}
    </nav>
  );
}
