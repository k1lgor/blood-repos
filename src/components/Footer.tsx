import type { Totals } from "../lib/types";
import { fmtFull } from "../lib/format";

export default function Footer({ totals }: { totals: Totals }) {
  const num = (v?: number) => (v != null ? fmtFull(v) : "—");
  return (
    <footer>
      <p>
        <strong>Sources.</strong> Candidates are gathered server-side from GitHub search:{" "}
        <code>topic:blood</code> ({num(totals.topicBlood)} repos on GitHub) by stars, forks,
        recent updates and newest in the last 180 days;{" "}
        <code>"package.blood" in:readme</code> ({num(totals.readmeMentions)} README mentions)
        and <code>"workspace.blood" in:readme</code> ({num(totals.workspaceReadmeMentions)}{" "}
        mentions) by stars and updates; <code>topic:blood-lang</code> ({num(totals.bloodLang)})
        and <code>topic:blood-language</code> ({num(totals.bloodLanguage)}) by stars. Results
        are merged and deduplicated — a gathered set, not every repo that exists.
      </p>
      <p>
        <strong>Root-only rule.</strong> A manifest badge is earned only by{" "}
        <code>package.blood</code> and/or <code>workspace.blood</code> verified in the repo
        root. Subdirectories are deliberately not checked; workspace members are listed for
        display and search only. Repos qualify through the <code>blood</code> topic, a verified
        root manifest or the curated list.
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
