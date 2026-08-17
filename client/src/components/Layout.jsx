import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate, useSearchParams, useLocation } from 'react-router-dom';
import { LayoutDashboard, Users, UserPlus, ClipboardList, FolderOpen, UserCog, BarChart3, RotateCcw, GitMerge, Search, Sun, Moon, UserCheck, FileEdit, AlertTriangle, Bell, Wallet, Share2, MessageSquareText, Settings, GraduationCap, Upload, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCounts } from '../context/CountsContext';
import { useTheme } from '../hooks/useTheme';
import { confirmActionToast } from '../utils/confirmDeleteToast';
import Wordmark from './Wordmark';

// Chunk 13 — full 7-role blueprint set (11_BLUEPRINT_DATA_MODEL.md).
const AVATAR_COLORS = {
  owner_board: '#DC2626',
  head_sales_center: '#EA580C',
  counsellor: '#2563EB',
  counsellor_btl: '#0891B2',
  digital_ttl: '#059669',
  agent: '#D97706',
  partner: '#7C3AED',
};
const ROLE_LABELS = {
  owner_board: 'Owner/Board',
  head_sales_center: 'Head of Sales',
  counsellor: 'Counsellor',
  counsellor_btl: 'Counsellor (BTL)',
  digital_ttl: 'Digital/TTL',
  agent: 'Agent',
  partner: 'Partner',
};

export default function Layout() {
  const { auth, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { counts } = useCounts();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();

  // The user-card (avatar + name) used to double as the logout button — a stray click
  // on your own name/avatar, which reads as "view profile" not "end session", silently
  // logged you out with no confirmation. Logout is now its own explicit control, and
  // always confirmed first regardless of which of the two entry points (sidebar for
  // desktop, topbar avatar for mobile — see .topbar-user-btn's comment) triggered it.
  function handleLogout() {
    confirmActionToast('Log out of your account?', { confirmLabel: 'Log out', danger: true }, logout);
  }
  const canSeeAll = !!auth?.user?.canSeeAll;
  const isTrainee = !!auth?.user?.isTrainee;
  // Self-scoped-only (Agent/Partner): can't own leads AND can't see everyone else's
  // either, so they get the minimal nav below rather than the full org view. Digital_TTL
  // also can't own leads but DOES have canSeeAll, so it falls through to the full nav.
  const isSelfScopedOnly = !auth?.user?.canOwnLeads && !canSeeAll;
  const [search, setSearch] = useState(searchParams.get('search') || '');

  useEffect(() => {
    setSearch(location.pathname === '/leads' ? searchParams.get('search') || '' : '');
  }, [location.pathname, searchParams]);

  function handleSearchChange(value) {
    setSearch(value);
    const params = value ? `?search=${encodeURIComponent(value)}` : '';
    navigate(`/leads${params}`);
  }

  // Agent/Partner can only intake and read their own leads (15_BLUEPRINT_ALERTS_ROLES.md,
  // addendum 2026-07-30) — no dashboard, applications, documents, or anything org-wide.
  const thirdPartyNav = [
    { to: '/leads', label: 'My Leads', icon: Users },
    { to: '/leads/new', label: 'New Lead', icon: UserPlus, end: true },
  ];
  const mainNav = [
    { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
    { to: '/leads', label: 'Leads', icon: Users, count: counts.leads },
    { to: '/leads/new', label: 'New Lead', icon: UserPlus, end: true },
    { to: '/applications', label: 'Applications', icon: ClipboardList, count: counts.applications },
    { to: '/referrals', label: 'Referrals', icon: Share2 },
    { to: '/documents', label: 'Documents', icon: FolderOpen, count: counts.documents },
    { to: '/notifications', label: 'Notifications', icon: Bell, count: counts.notifications },
    { to: '/communication-templates', label: 'Templates', icon: MessageSquareText },
  ];
  // Each item only shown if the logged-in employee actually has the permission the
  // backend route requires — a role with, say, only canSeeAll (Digital_TTL) sees Reports
  // but not Counselors/Edit Requests/Duplicates, rather than a section that's all-or-nothing.
  const managementNav = [
    { to: '/counselors', label: 'Counselors', icon: UserCog, count: counts.counselors, requires: 'canEditConfig' },
    { to: '/pending-approvals', label: 'Pending Approvals', icon: UserCheck, requires: 'canEditConfig' },
    { to: '/edit-requests', label: 'Edit Requests', icon: FileEdit, requires: 'canEditConfig' },
    { to: '/configuration', label: 'Configuration', icon: Settings, requires: 'canEditConfig' },
    { to: '/tracker/programmes/import', label: 'Import Universities', icon: Upload, requires: 'canEditConfig' },
    { to: '/students', label: 'Students', icon: GraduationCap, requires: 'canSeeAll' },
    { to: '/reports', label: 'Reports', icon: BarChart3, requires: 'canSeeAll' },
    { to: '/duplicates', label: 'Duplicates', icon: GitMerge, requires: 'canMerge' },
    { to: '/alerts', label: 'Alerts', icon: AlertTriangle, count: counts.alerts, requires: 'canSeeAll' },
    { to: '/finance', label: 'Finance', icon: Wallet, requires: 'canSeeAll' },
  ].filter((item) => !!auth?.user?.[item.requires]);
  // Shared practice pool for canSeeAll + trainee counselors (02_ARCHITECTURE.md) — not a
  // plain admin-only feature, so it's kept separate from managementNav.
  const showChurned = canSeeAll || isTrainee;
  const churnedNav = showChurned ? [{ to: '/churned', label: 'Churned Leads', icon: RotateCcw }] : [];
  const allNavItems = isSelfScopedOnly
    ? thirdPartyNav
    : [...mainNav, ...managementNav, ...churnedNav];

  return (
    <div className="app-layout">
      <aside className="sidebar">
        <div className="sidebar-header">
          <Wordmark />
        </div>
        <nav className="sidebar-nav">
          {isSelfScopedOnly ? (
            <NavSection title="Main" items={thirdPartyNav} />
          ) : (
            <>
              <NavSection title="Main" items={mainNav} />
              {managementNav.length > 0 && <NavSection title="Management" items={managementNav} />}
              {showChurned && <NavSection title="Practice Pool" items={churnedNav} />}
            </>
          )}
        </nav>
        <div className="sidebar-footer">
          <div className="user-card">
            <div
              className="user-avatar"
              style={{ background: AVATAR_COLORS[auth?.user?.role] || AVATAR_COLORS.counsellor }}
            >
              {auth?.user?.name?.[0]}
            </div>
            <div className="user-info">
              <div className="user-name">{auth?.user?.name}</div>
              <div className="user-role">{ROLE_LABELS[auth?.user?.role] || 'Counsellor'}</div>
            </div>
          </div>
          <button type="button" className="logout-btn" onClick={handleLogout} title="Log out">
            <LogOut size={16} />
          </button>
        </div>
      </aside>

      <div className="main-area">
        <div className="topbar">
          <div className="topbar-left">
            <h2>{pageTitle(location.pathname)}</h2>
          </div>
          <div className="flex items-center gap-3">
            <div className="topbar-search">
              <span className="icon"><Search size={14} /></span>
              <input
                type="text"
                placeholder="Search leads..."
                value={search}
                onChange={(e) => handleSearchChange(e.target.value)}
              />
            </div>
            <button type="button" className="theme-btn" onClick={toggleTheme} title="Toggle theme">
              {theme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
            </button>
            <button
              type="button"
              className="theme-btn topbar-user-btn"
              onClick={handleLogout}
              title="Log out"
              style={{ background: AVATAR_COLORS[auth?.user?.role] || AVATAR_COLORS.counsellor, color: 'white', border: 'none' }}
            >
              {auth?.user?.name?.[0]}
            </button>
          </div>
        </div>
        <div className="page-content">
          <Outlet />
        </div>
      </div>

      <nav className="bottom-nav">
        <div className="bottom-nav-inner">
          {allNavItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `bottom-nav-item ${isActive ? 'active' : ''}`}
            >
              <span className="icon"><item.icon size={17} /></span>
              <span className="label">{item.label}</span>
              {!!item.count && <span className="dot" />}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}

function NavSection({ title, items }) {
  return (
    <div className="nav-section">
      <div className="nav-section-title">{title}</div>
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
        >
          <span className="icon"><item.icon size={16} /></span>
          {item.label}
          {item.count != null && <span className="count">{item.count}</span>}
        </NavLink>
      ))}
    </div>
  );
}

function pageTitle(pathname) {
  if (pathname === '/') return 'Dashboard';
  if (pathname.startsWith('/leads')) return 'Leads';
  if (pathname.startsWith('/applications')) return 'Applications';
  if (pathname.startsWith('/referrals')) return 'Referrals';
  if (pathname.startsWith('/documents')) return 'Documents';
  if (pathname.startsWith('/counselors')) return 'Counselors';
  if (pathname.startsWith('/pending-approvals')) return 'Pending Approvals';
  if (pathname.startsWith('/edit-requests')) return 'Edit Requests';
  if (pathname.startsWith('/configuration')) return 'Configuration';
  if (pathname.startsWith('/tracker/programmes/import')) return 'Import Universities';
  if (pathname.startsWith('/students')) return 'Students';
  if (pathname.startsWith('/reports')) return 'Reports';
  if (pathname.startsWith('/churned')) return 'Churned Leads';
  if (pathname.startsWith('/duplicates')) return 'Duplicates';
  if (pathname.startsWith('/alerts')) return 'Alerts';
  if (pathname.startsWith('/finance')) return 'Finance';
  if (pathname.startsWith('/communication-templates')) return 'Communication Templates';
  return '';
}
