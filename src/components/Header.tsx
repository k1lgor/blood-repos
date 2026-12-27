import { useEffect, useRef } from "react";
import { Droplet, Github, RefreshCw } from "lucide-react";
import { relTime } from "../lib/format";
import type { Repo } from "../lib/types";
import StatStrip from "./StatStrip";

interface Props {
  asOf: string | null;
  loading: boolean;
  onRefresh: () => void;
  repos: Repo[];
  total: number;
}

// Draw the dot mesh once. Filtering changes its amplitude via CSS.
function Ribbon({ fraction }: { fraction: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    context.setTransform(2, 0, 0, 2, 0, 0);
    context.clearRect(0, 0, 1000, 300);
    for (let row = 0; row < 55; row++) {
      const depth = row / 54;
      context.fillStyle = `rgb(255 ${20 + depth * 45} ${50 + depth * 40})`;
      context.globalAlpha = 0.22 + depth * 0.72;
      for (let x = 0; x <= 1000; x += 5) {
        const phase = x / 93 - depth * 2;
        const y = 146 + 78 * Math.sin(phase) + 38 * Math.cos(x / 51 + depth * 3) + 100 * (depth - 0.5);
        context.beginPath();
        context.arc(x + depth * 35, y, 0.65 + depth * 0.8, 0, Math.PI * 2);
        context.fill();
      }
    }
  }, []);
  return (
    <canvas
      ref={canvas}
      width="2000"
      height="600"
      aria-hidden="true"
      style={{ transform: `scaleY(${0.25 + 0.75 * Math.sqrt(fraction)})` }}
    />
  );
}

export default function Header({ asOf, loading, onRefresh, repos, total }: Props) {
  return (
    <header>
      <Ribbon fraction={total ? repos.length / total : 0} />
      <div className="wrap masthead">
        <div className="brand">
          <Droplet size={50} fill="currentColor" strokeWidth={1.5} />
          <h1>Blood Repos</h1>
        </div>
        <div className="actions">
          {asOf && (
            <time dateTime={asOf} title={new Date(asOf).toLocaleString()}>
              Updated {relTime(asOf)}
            </time>
          )}
          <button
            type="button"
            onClick={onRefresh}
            disabled={loading}
            aria-label="Refresh repositories"
            title="Refresh repositories"
          >
            <RefreshCw size={17} className={loading ? "spin" : ""} />
          </button>
          <a
            href="https://github.com/k1lgor/blood-repos"
            target="_blank"
            rel="noopener"
            aria-label="Blood Repos on GitHub"
            title="Blood Repos on GitHub"
          >
            <Github size={19} />
          </a>
        </div>
        <p>Explore the Blood language ecosystem on GitHub.</p>
        <StatStrip repos={repos} />
      </div>
    </header>
  );
}
