import type { Repo } from "../lib/types";
import { fmtCompact, fmtDate, fmtSize, isFresh, langColor, relTime } from "../lib/format";

interface Props {
  repo: Repo;
  rank: number;
  onTopic: (topic: string) => void;
}

export default function RepoRow({ repo: r, rank, onTopic }: Props) {
  const members = r.workspaceMembers.slice(0, 6);
  const extraMembers = r.workspaceMembers.length - members.length;
  return (
    <li className="row">
      <div className="rank">{rank}</div>
      <div className="row-body">
        <span className="repo-name">
          <span className="owner">{r.owner} /</span>{" "}
          <a href={r.htmlUrl} target="_blank" rel="noopener" aria-label={`${r.owner}/${r.name} on GitHub`}>{r.name}</a>
        </span>
        <span className="badges">
          {r.hasWorkspaceBlood && <span className="badge ws">workspace.blood ✓</span>}
          {r.hasPackageBlood && <span className="badge pkg">package.blood ✓</span>}
          {r.inTopicBlood && <span className="badge topic">topic:blood</span>}
          {r.fork && <span className="badge flag">fork</span>}
          {r.archived && <span className="badge flag">archived</span>}
        </span>
        {r.description && <p className="desc">{r.description}</p>}
        <div className="meta">
          <span className="stars">★ {fmtCompact(r.stars)}</span>
          <span>⑂ {fmtCompact(r.forks)}</span>
          <span>◉ {fmtCompact(r.watchers)}</span>
          <span>issues {fmtCompact(r.openIssues)}</span>
          {r.language && (
            <span className="lang">
              <span className="dot" style={{ background: langColor(r.language) }} />
              {r.language}
            </span>
          )}
          <span className={isFresh(r.pushedAt) ? "fresh" : ""}>
            pushed {relTime(r.pushedAt)}
          </span>
          <span className="hide-mobile">created {fmtDate(r.createdAt)}</span>
          <span className="hide-narrow">{fmtSize(r.sizeKb)}</span>
          {r.license && <span className="hide-narrow">{r.license}</span>}
        </div>
        {(r.hasPackageBlood || r.hasWorkspaceBlood || members.length > 0) && (
          <div className="manifest-line">
            {r.hasPackageBlood && (
              <a href={`${r.htmlUrl}/blob/HEAD/package.blood`} target="_blank" rel="noopener" aria-label={`package.blood manifest of ${r.owner}/${r.name}`}>
                package.blood ↗
              </a>
            )}
            {r.hasWorkspaceBlood && (
              <a href={`${r.htmlUrl}/blob/HEAD/workspace.blood`} target="_blank" rel="noopener" aria-label={`workspace.blood manifest of ${r.owner}/${r.name}`}>
                workspace.blood ↗
              </a>
            )}
            {members.length > 0 && (
              <span>
                workspace members: {members.join(", ")}
                {extraMembers > 0 ? ` +${extraMembers} more` : ""}
              </span>
            )}
          </div>
        )}
        {r.topics.length > 0 && (
          <div className="topics">
            {r.topics.slice(0, 6).map((t) => (
              <button type="button" key={t} className="topic-chip" onClick={() => onTopic(t)}>
                {t}
              </button>
            ))}
          </div>
        )}
      </div>
    </li>
  );
}
