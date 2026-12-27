/**
 * Header blood band, ported from the Muse Space: full-viewport-width,
 * pooled-blood top edge, 18 fixed-pixel-size drips positioned by left %
 * (fixed size, never stretched), corner splatters clipped by the
 * viewport edges, small splatters and tiny flecks.
 */

type Tone = "dark" | "mid" | "bright";
const TONE_FILL: Record<Tone, string> = {
  dark: "var(--drip-dark)",
  mid: "var(--drip-mid)",
  bright: "var(--drip-bright)",
};

function Drip({
  w, h, tone, detached,
}: { w: number; h: number; tone: Tone; detached?: boolean }) {
  const cx = w / 2;
  const neck = Math.max(1.2, w * 0.14);
  const mainH = detached ? h - w * 1.5 : h;
  const bulbY = mainH - w * 0.5;
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      <path
        d={`M ${cx - neck} 0 L ${cx - neck} ${bulbY - w * 0.55}
          C ${cx - neck} ${bulbY - w * 0.1}, ${cx - w * 0.5} ${bulbY - w * 0.28}, ${cx - w * 0.48} ${bulbY + w * 0.05}
          C ${cx - w * 0.44} ${mainH - w * 0.08}, ${cx - w * 0.18} ${mainH}, ${cx + w * 0.04} ${mainH}
          C ${cx + w * 0.34} ${mainH}, ${cx + w * 0.5} ${bulbY + w * 0.3}, ${cx + w * 0.44} ${bulbY - w * 0.05}
          C ${cx + w * 0.38} ${bulbY - w * 0.42}, ${cx + neck} ${bulbY - w * 0.6}, ${cx + neck} 0 Z`}
        fill={TONE_FILL[tone]}
      />
      {/* shaded side */}
      <path
        d={`M ${cx - neck} 0 L ${cx - neck} ${bulbY - w * 0.4}
          C ${cx - w * 0.3} ${bulbY - w * 0.2}, ${cx - w * 0.34} ${bulbY + w * 0.25}, ${cx - w * 0.1} ${mainH - w * 0.12}
          L ${cx - w * 0.02} ${mainH - w * 0.12} C ${cx - w * 0.16} ${bulbY + w * 0.1}, ${cx} ${bulbY - w * 0.3}, ${cx} 0 Z`}
        fill="var(--drip-dark)"
        opacity=".55"
      />
      {/* wet highlight */}
      <ellipse
        cx={cx - w * 0.18}
        cy={bulbY + w * 0.08}
        rx={w * 0.1}
        ry={w * 0.2}
        fill="#ffffff"
        opacity=".5"
      />
      {detached && (
        <>
          <path
            d={`M ${cx} ${h - w * 1.2} C ${cx + w * 0.42} ${h - w * 0.74}, ${cx + w * 0.46} ${h - w * 0.34}, ${cx} ${h - w * 0.06} C ${cx - w * 0.46} ${h - w * 0.34}, ${cx - w * 0.42} ${h - w * 0.74}, ${cx} ${h - w * 1.2} Z`}
            fill={TONE_FILL[tone]}
          />
          <ellipse
            cx={cx - w * 0.16}
            cy={h - w * 0.42}
            rx={w * 0.1}
            ry={w * 0.17}
            fill="#ffffff"
            opacity=".5"
          />
        </>
      )}
    </svg>
  );
}

function Splat({ size, seed }: { size: number; seed: number }) {
  const cx = size / 2;
  const cy = size / 2;
  const pts: [number, number][] = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    const r = size * (0.2 + 0.13 * Math.abs(Math.sin(seed * 3.7 + i * 2.3)));
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r * 0.82]);
  }
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i <= pts.length; i++) {
    const p = pts[i % pts.length];
    const prev = pts[(i - 1) % pts.length];
    const mx = ((prev[0] + p[0]) / 2).toFixed(1);
    const my = ((prev[1] + p[1]) / 2).toFixed(1);
    d += ` Q ${prev[0].toFixed(1)} ${prev[1].toFixed(1)} ${mx} ${my}`;
  }
  d += " Z";
  const sats = [];
  for (let i = 0; i < 7; i++) {
    const a = seed + i * 0.95;
    const dist = size * (0.36 + 0.05 * ((i * 37 + seed * 10) % 4));
    const x = cx + Math.cos(a) * dist;
    const y = cy + Math.sin(a) * dist * 0.8;
    const r = Math.max(1.1, size * 0.045 - i * size * 0.004);
    sats.push(
      <g key={i}>
        {i < 3 && (
          <line
            x1={cx}
            y1={cy}
            x2={x.toFixed(1)}
            y2={y.toFixed(1)}
            stroke="var(--drip-mid)"
            strokeWidth={(r * 0.9).toFixed(1)}
            strokeLinecap="round"
            opacity=".8"
          />
        )}
        <circle cx={x.toFixed(1)} cy={y.toFixed(1)} r={r.toFixed(1)} fill="var(--drip-mid)" />
      </g>,
    );
  }
  return (
    <svg width="100%" height="100%" viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
      {sats}
      <path d={d} fill="var(--drip-mid)" />
      <ellipse
        cx={cx - size * 0.09}
        cy={cy - size * 0.08}
        rx={size * 0.07}
        ry={size * 0.045}
        fill="#ffffff"
        opacity=".45"
      />
      <ellipse
        cx={cx + size * 0.05}
        cy={cy + size * 0.07}
        rx={size * 0.13}
        ry={size * 0.09}
        fill="var(--drip-dark)"
        opacity=".5"
      />
    </svg>
  );
}

/* left %, width px, height px, tone, detached, wide-only */
const DRIPS: [number, number, number, Tone, boolean, boolean][] = [
  [2.6, 12, 44, "mid", false, false],
  [8.4, 8, 28, "dark", false, true],
  [13.9, 15, 58, "bright", true, false],
  [19.7, 9, 34, "mid", false, false],
  [25.3, 13, 50, "dark", false, true],
  [30.8, 7, 24, "bright", false, false],
  [36.4, 16, 63, "mid", true, false],
  [42.1, 10, 38, "dark", false, true],
  [47.6, 14, 54, "bright", false, false],
  [53.2, 8, 30, "mid", false, false],
  [58.7, 17, 60, "dark", true, false],
  [64.3, 9, 36, "bright", false, true],
  [69.9, 13, 48, "mid", false, false],
  [75.4, 7, 26, "dark", false, false],
  [81.0, 15, 56, "bright", true, false],
  [86.5, 10, 40, "mid", false, true],
  [91.8, 12, 46, "dark", false, false],
  [96.8, 9, 32, "bright", false, false],
];

/* left %, top px, size px, rotation deg */
const FLECKS: [number, number, number, number][] = [
  [6.2, 34, 5, 24], [16.8, 52, 4, -30], [23.5, 26, 6, 40], [33.9, 58, 4, 12],
  [39.8, 30, 5, -18], [50.4, 62, 4, 33], [56.1, 28, 6, -42], [67.2, 54, 4, 20],
  [72.8, 32, 5, -26], [83.6, 60, 4, 38], [89.4, 28, 6, -14], [94.7, 50, 4, 28],
];

export default function BloodDrips() {
  return (
    <div className="drip-band" aria-hidden="true">
      {/* pooled blood along the top edge, uneven thickness */}
      <svg
        className="pool-svg"
        viewBox="0 0 1200 22"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path
          d="M0 0 H1200 V7 C1140 13 1090 4 1030 10 C970 16 920 5 860 11 C800 17 750 6 690 12 C630 18 580 5 520 10 C460 15 410 4 350 11 C290 17 240 6 180 12 C120 18 60 8 0 13 Z"
          fill="var(--drip-mid)"
        />
        <path
          d="M0 0 H1200 V4 C1100 8 1000 2 900 6 C800 10 700 3 600 7 C500 11 400 3 300 6 C200 9 100 4 0 7 Z"
          fill="var(--drip-dark)"
          opacity=".55"
        />
        <path
          d="M40 3 C220 1 420 2 620 3 C820 4 1020 2 1160 3"
          stroke="#ffffff"
          strokeWidth="1.6"
          strokeLinecap="round"
          fill="none"
          opacity=".35"
        />
      </svg>
      {DRIPS.map(([left, w, h, tone, detached, wideOnly], i) => (
        <span
          className={`drip${wideOnly ? " drip-wide-only" : ""}`}
          style={{ left: `${left}%` }}
          key={i}
        >
          <Drip w={w} h={h} tone={tone} detached={detached} />
        </span>
      ))}
      <span className="splat splat-left">
        <Splat size={112} seed={2} />
      </span>
      <span className="splat splat-right">
        <Splat size={128} seed={5} />
      </span>
      <span className="splat splat-mid-a">
        <Splat size={64} seed={9} />
      </span>
      <span className="splat splat-mid-b">
        <Splat size={52} seed={13} />
      </span>
      {FLECKS.map(([left, top, size, rot], i) => (
        <svg
          className="fleck"
          key={i}
          width={size}
          height={size * 1.4}
          viewBox="0 0 10 14"
          style={{ left: `${left}%`, top, transform: `rotate(${rot}deg)` }}
          aria-hidden="true"
        >
          <path
            d="M5 0 C8 4.5 9.2 7.4 9.2 9.6 C9.2 12.2 7.3 14 5 14 C2.7 14 .8 12.2 .8 9.6 C.8 7.4 2 4.5 5 0 Z"
            fill="var(--drip-mid)"
          />
        </svg>
      ))}
    </div>
  );
}
