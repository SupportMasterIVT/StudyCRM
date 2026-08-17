// Small dependency-free donut chart (CSS conic-gradient) — used by the Admin dashboard's
// Lead Source Breakdown panel. No charting library in this project; a single donut
// doesn't justify adding one.
export default function DonutChart({ segments, size = 160, thickness = 24 }) {
  const total = segments.reduce((sum, s) => sum + s.value, 0);

  let cumulative = 0;
  const stops = segments.map((s) => {
    const start = total ? (cumulative / total) * 100 : 0;
    cumulative += s.value;
    const end = total ? (cumulative / total) * 100 : 0;
    return `${s.color} ${start}% ${end}%`;
  });

  const background = total ? `conic-gradient(${stops.join(', ')})` : 'var(--border)';

  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background,
        position: 'relative',
        flexShrink: 0,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: thickness,
          borderRadius: '50%',
          background: 'var(--bg-card)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'column',
        }}
      >
        <div style={{ fontSize: '1.25rem', fontWeight: 700 }}>{total}</div>
        <div style={{ fontSize: '0.625rem', color: 'var(--fg-muted)' }}>Leads</div>
      </div>
    </div>
  );
}
