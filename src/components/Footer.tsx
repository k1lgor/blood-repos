import type { Totals } from "../lib/types";
import { fmtFull } from "../lib/format";

export default function Footer({ totals }: { totals: Totals }) {
  const num = (v?: number) => (v != null ? fmtFull(v) : "—");
  return (
    <footer>
      <p>
        <strong>Sources.</strong> Candidates are gathered server-side from GitHub search:{" "}
        <code>"package.blood" in:readme</code> ({num(totals.readmeMentions)} README mentions)
        and <code>"workspace.blood" in:readme</code> ({num(totals.workspaceReadmeMentions)}{" "}
        mentions) by stars and updates;{" "}
        <code>"to Blood"</code> ({num(totals.toBlood)}) / <code>"in Blood"</code> (
        {num(totals.inBlood)}) description phrases that only surface candidates for
        verification; plus code-search sweeps for{" "}
        <code>package.blood</code> / <code>workspace.blood</code> manifests and{" "}
        <code>.blood</code> files anywhere in a repo, partitioned by common
        subdirectory names and rotating per refresh (GitHub caps search at 1,000
        results per query, so no single sweep is a full census). Results are merged
        and deduplicated — a
        gathered set, not every repo that exists.
      </p>
      <p>
        <strong>How repos get in.</strong> Verified Blood code decides: a root{" "}
        <code>package.blood</code> and/or <code>workspace.blood</code> is the strongest
        signal and earns the manifest badge (that check is root-only on purpose).
        Repos also get in by keeping a manifest in a subdirectory, or by
        containing <code>.blood</code> files at all
        (“in Blood” / “to Blood” phrases and README mentions alone don’t count —
        verified code decides; topic tags are not used, they were too noisy)
        — no star minimum, so brand-new projects match too. Missing a Blood project,
        or seeing one that doesn’t belong? Open an issue on GitHub — curated additions
        and removals are considered case by case.
      </p>
      <p>
        <strong>Cache &amp; rate limits.</strong> Data is gathered by the{" "}
        <code>/api/repos</code> serverless function and cached for 6 hours (plus a daily cron
        refresh on Vercel), so visitors never burn GitHub rate limits. Refresh forces a new
        pull. Inconclusive manifest checks keep their previous verdict instead of flipping to
        “no”.
      </p>
    </footer>
  );
}
