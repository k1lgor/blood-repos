import type { Repo, Totals } from "../lib/types";
import { fmtFull } from "../lib/format";

interface Props {
  repos: Repo[];
  totals: Totals;
  starsInView: number;
}

export default function StatStrip({ repos, totals, starsInView }: Props) {
  const gatheredTopic = repos.filter((r) => r.inTopicBlood).length;
  return (
    <section className="stats" aria-label="Headline numbers">
      <div className="stat">
        <div className="lbl">topic:blood on GitHub</div>
        <a href="https://github.com/topics/blood" target="_blank" rel="noopener">
          <div className="num">{totals.topicBlood != null ? fmtFull(totals.topicBlood) : "—"}</div>
        </a>
        <div className="sub">{fmtFull(gatheredTopic)} gathered here</div>
      </div>
      <div className="stat">
        <div className="lbl">verified package.blood</div>
        <div className="num">{fmtFull(repos.filter((r) => r.hasPackageBlood).length)}</div>
        <div className="sub">verified at repo root</div>
      </div>
      <div className="stat">
        <div className="lbl">verified workspace.blood</div>
        <div className="num">{fmtFull(repos.filter((r) => r.hasWorkspaceBlood).length)}</div>
        <div className="sub">verified at repo root</div>
      </div>
      <div className="stat">
        <div className="lbl">repos in dashboard</div>
        <div className="num">{fmtFull(repos.length)}</div>
        <div className="sub">{fmtFull(starsInView)} ★ in current view</div>
      </div>
    </section>
  );
}
