import { BookMarked, Boxes, Package, Star } from "lucide-react";
import type { Repo } from "../lib/types";
import { fmtCompact, fmtFull } from "../lib/format";

export default function StatStrip({ repos }: { repos: Repo[] }) {
  const packages = repos.filter((r) => r.hasPackageBlood).length;
  const workspaces = repos.filter((r) => r.hasWorkspaceBlood).length;
  const stars = repos.reduce((sum, r) => sum + r.stars, 0);
  return (
    <section className="stats" aria-label="Matching repositories">
      <span>
        <BookMarked />
        <b>{fmtFull(repos.length)}</b> {repos.length === 1 ? "Repo" : "Repos"}
      </span>
      <span>
        <Package />
        <b>{fmtFull(packages)}</b> {packages === 1 ? "Package" : "Packages"}
      </span>
      <span>
        <Boxes />
        <b>{fmtFull(workspaces)}</b> {workspaces === 1 ? "Workspace" : "Workspaces"}
      </span>
      <span title={fmtFull(stars)}>
        <Star />
        <b>{fmtCompact(stars)}</b> {stars === 1 ? "Star" : "Stars"}
      </span>
    </section>
  );
}
