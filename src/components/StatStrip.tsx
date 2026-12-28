import type { Repo } from "../lib/types";
import { fmtCompact, fmtFull } from "../lib/format";

export default function StatStrip({ repos }: { repos: Repo[] }) {
  const packages = repos.filter((r) => r.hasPackageBlood).length;
  const workspaces = repos.filter((r) => r.hasWorkspaceBlood).length;
  const stars = repos.reduce((sum, r) => sum + r.stars, 0);
  return (
    <p className="stats">
      <mark>{fmtFull(repos.length)} {repos.length === 1 ? "repo" : "repos"}</mark> on GitHub with{" "}
      <mark title={fmtFull(stars)}>{fmtCompact(stars)} {stars === 1 ? "star" : "stars"}</mark>.<br />
      Verified manifests for{" "}
      <mark>{fmtFull(packages)} {packages === 1 ? "package" : "packages"}</mark> and{" "}
      <mark>{fmtFull(workspaces)} {workspaces === 1 ? "workspace" : "workspaces"}</mark>.
    </p>
  );
}
