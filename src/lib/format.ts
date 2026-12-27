const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
const full = new Intl.NumberFormat("en");

export const fmtCompact = (n: number) => compact.format(n);
export const fmtFull = (n: number) => full.format(n);

export function fmtSize(kb: number | null): string {
  if (kb == null) return "—";
  if (kb < 1024) return full.format(kb) + " KB";
  return (kb / 1024).toFixed(1) + " MB";
}

export function relTime(iso: string): string {
  const t = Date.parse(iso);
  if (!t) return "—";
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 3600) return Math.max(1, Math.floor(s / 60)) + "m ago";
  if (s < 86400) return Math.floor(s / 3600) + "h ago";
  const d = Math.floor(s / 86400);
  if (d < 30) return d + "d ago";
  if (d < 365) return Math.floor(d / 30) + "mo ago";
  return (d / 365).toFixed(1).replace(/\.0$/, "") + "y ago";
}

export function fmtDate(iso: string): string {
  const t = Date.parse(iso);
  return t ? new Date(t).toISOString().slice(0, 10) : "—";
}

export function isFresh(iso: string): boolean {
  const t = Date.parse(iso);
  return !!t && Date.now() - t < 7 * 86400e3;
}

const LANG_COLORS: Record<string, string> = {
  Blood: "#c1121f", Rust: "#dea584", Go: "#00add8", Python: "#3572a5",
  JavaScript: "#f1e05a", TypeScript: "#3178c6", C: "#555555", "C++": "#f34b7d",
  "C#": "#178600", Java: "#b07219", Kotlin: "#a97bff", Swift: "#f05138",
  Ruby: "#701516", Shell: "#89e051", HTML: "#e34c26", CSS: "#663399",
  Zig: "#ec915c", Haskell: "#5e5086", Lua: "#2c2d72", PHP: "#4f5d95",
  Dart: "#00b4ab", Elixir: "#6e4a7e", Erlang: "#b83998", OCaml: "#ef7a08",
  Nim: "#ffe953", Crystal: "#000100", V: "#4f87c4", Odin: "#60a5fa",
  Jakt: "#f0c040", Vale: "#5b8def",
};

export function langColor(lang: string | null): string {
  if (!lang) return "#999";
  if (LANG_COLORS[lang]) return LANG_COLORS[lang];
  let h = 0;
  for (const c of lang) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `hsl(${h},55%,48%)`;
}
