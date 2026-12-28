import { ChevronDown, GitFork, Star } from "lucide-react";
import type { Repo } from "../lib/types";
import { fmtCompact, fmtDate, fmtFull, fmtSize, relTime } from "../lib/format";

interface Props {
  repo: Repo;
  rank: number;
  onTopic: (topic: string) => void;
}

export default function RepoRow({ repo: r, rank, onTopic }: Props) {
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
        {r.sources.includes("written-in-blood") && <span>written in Blood</span>}
        {r.hasSubdirPackageBlood && <span>subdir package.blood</span>}
        {r.hasSubdirWorkspaceBlood && <span>subdir workspace.blood</span>}
        {(r.bloodFileCount ?? 0) > 0 && (
          <span>
            {fmtFull(r.bloodFileCount ?? 0)} .blood{" "}
            {r.bloodFileCount === 1 ? "file" : "files"}
          </span>
        )}
      </div>
      <details>
        <summary aria-label={`Details for ${r.fullName}`} title="Repository details">
          <ChevronDown size={18} />
        </summary>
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
      </details>
    </li>
  );
}
