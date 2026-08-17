// Real logo (client/public/logo.png) — a wide wordmark with dark-gray text, so it needs
// a light chip behind it wherever the surrounding surface is dark (sidebar, login
// gradient) to stay legible; sizing differs per surface to match the old text-based
// treatment's proportions.
const SIZES = {
  login: { height: 64, padding: '14px 22px' },
  student: { height: 40, padding: '6px 14px' },
  sidebar: { height: 40, padding: '6px 12px' },
};

export default function Wordmark({ variant = 'sidebar', className = '' }) {
  const { height, padding } = SIZES[variant] || SIZES.sidebar;
  const chip = (
    <span className={`inline-flex items-center rounded-lg bg-white ${className}`} style={{ padding }}>
      <img src="/logo.png" alt="StudyATW" style={{ height, display: 'block', width: 'auto' }} />
    </span>
  );

  // The login screen isn't a flex container (unlike the sidebar header / student header,
  // where this chip is naturally positioned by the parent's flex layout) — it needs
  // explicit centering, same as the old <h1 style="text-align:center"> it replaced.
  if (variant === 'login') {
    return <div style={{ textAlign: 'center' }}>{chip}</div>;
  }

  return chip;
}
