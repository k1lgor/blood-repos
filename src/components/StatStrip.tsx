import type { Repo } from "../lib/types";
import { fmtCompact, fmtFull } from "../lib/format";

export default function StatStrip({
  repos,
  pending = false,
}: {
  repos: Repo[];
  pending?: boolean;
}) {
  const packages = repos.filter((r) => r.hasPackageBlood).length;
  const workspaces = repos.filter((r) => r.hasWorkspaceBlood).length;
  const stars = repos.reduce((sum, r) => sum + r.stars, 0);
  // Hidden placeholders reserve the same wrapping as the initial summary.
  const count = (n: number) => pending ? "000" : fmtFull(n);
  return (
    <p className={pending ? "stats stats-pending" : "stats"} aria-hidden={pending || undefined}>
      <mark>{count(repos.length)} {repos.length === 1 ? "repo" : "repos"}</mark> on GitHub with{" "}
      <mark title={fmtFull(stars)}>{pending ? "00.0K" : fmtCompact(stars)} {stars === 1 ? "star" : "stars"}</mark>.<br />
      Verified manifests for{" "}
      <mark>{count(packages)} {packages === 1 ? "package" : "packages"}</mark> and{" "}
      <mark>{count(workspaces)} {workspaces === 1 ? "workspace" : "workspaces"}</mark>.
    </p>
  );
}
