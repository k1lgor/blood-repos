import { memo, useState } from "react";
import { ChevronDown, GitFork, Star } from "lucide-react";
import type { Repo } from "../lib/types";
import { fmtCompact, fmtDate, fmtFull, fmtSize, relTime } from "../lib/format";

interface Props {
  repo: Repo;
  rank: number;
  onTopic: (topic: string) => void;
}

export default memo(function RepoRow({ repo: r, rank, onTopic }: Props) {
  const [detailsOpen, setDetailsOpen] = useState(false);

  return (
    <li className="row">
      <span className="rank">{rank}</span>
      <div className="repo-title">
        <a href={r.htmlUrl} target="_blank" rel="noopener" aria-label={`${r.fullName} on GitHub`}>
          <span>{r.owner}/</span>
          {r.name} ↗
        </a>
        {r.fork && <small>Fork</small>}
        {r.archived && <small>Archived</small>}
      </div>
      <div className="numbers">
        <span title={`${fmtFull(r.stars)} stars`}>
          <Star /> {fmtCompact(r.stars)}
        </span>
        <span title={`${fmtFull(r.forks)} forks`}>
          <GitFork /> {fmtCompact(r.forks)}
        </span>
      </div>
      {r.description && <p>{r.description}</p>}
      <div className="meta">
        {r.language && <span>{r.language}</span>}
        <time dateTime={r.pushedAt} title={fmtDate(r.pushedAt)}>
          pushed {relTime(r.pushedAt)}
        </time>
        {r.inTopicBlood && (
          <button type="button" onClick={() => onTopic("blood")}>
            topic:blood
          </button>
        )}
        {r.hasPackageBlood && (
          <a href={`${r.htmlUrl}/blob/HEAD/package.blood`} target="_blank" rel="noopener">
            package.blood ↗
          </a>
        )}
        {r.hasWorkspaceBlood && (
          <a href={`${r.htmlUrl}/blob/HEAD/workspace.blood`} target="_blank" rel="noopener">
            workspace.blood ↗
          </a>
        )}
      </div>
      <details onToggle={(event) => setDetailsOpen(event.currentTarget.open)}>
        <summary aria-label={`Details for ${r.fullName}`} title="Repository details">
          <ChevronDown size={18} />
        </summary>
        {detailsOpen && (
          <div className="details">
            <span>{fmtFull(r.watchers)} watchers</span>
            <span>{fmtFull(r.openIssues)} open issues</span>
            <span>Created {fmtDate(r.createdAt)}</span>
            <span>{fmtSize(r.sizeKb)}</span>
            {r.license && <span>{r.license}</span>}
            {r.workspaceMembers.length > 0 && <p>Workspace members · {r.workspaceMembers.join(", ")}</p>}
            {r.topics.length > 0 && (
              <div className="topics">
                {r.topics.map((t) => (
                  <button type="button" key={t} onClick={() => onTopic(t)}>
                    {t}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </details>
    </li>
  );
});
