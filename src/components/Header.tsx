interface Props {
  asOf: string | null;
  loading: boolean;
  onRefresh: () => void;
}

export default function Header({ asOf, loading, onRefresh }: Props) {
  return (
    <section className="site-header">
      <div className="head-row">
        <div>
          <p className="eyebrow">GITHUB · TOPIC:BLOOD + PACKAGE.BLOOD + WORKSPACE.BLOOD</p>
          <h1>
            <span className="blood-word">Blood</span> repos, ranked your way
          </h1>
        </div>
        <div className="head-side">
          <button type="button" className="refresh-btn" onClick={onRefresh} disabled={loading}>
            {loading ? "Refreshing from GitHub…" : "↻ Refresh"}
          </button>
          <p className="updated-line">
            {asOf ? `Updated ${new Date(asOf).toLocaleString()}` : "Not loaded yet"}
          </p>
        </div>
      </div>
    </section>
  );
}
