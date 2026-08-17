import { NavLink, Outlet } from 'react-router-dom';
import { LayoutDashboard, ClipboardList, FolderOpen, UserCircle, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { confirmActionToast } from '../utils/confirmDeleteToast';
import Wordmark from './Wordmark';

const NAV_ITEMS = [
  { to: '/student', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/student/applications', label: 'Applications', icon: ClipboardList },
  { to: '/student/documents', label: 'Documents', icon: FolderOpen },
  { to: '/student/profile', label: 'My Profile', icon: UserCircle },
];

// The persistent chrome for every /student/* route (sidebar desktop, topbar+bottom-nav
// mobile — same split pattern as the employee-side Layout.jsx) — individual pages
// (StudentDashboard, StudentApplications, StudentDocuments, StudentProfile) render only
// their own content via <Outlet/>, wrapped in a .sp-page for consistent spacing.
export default function StudentLayout() {
  const { auth, logout } = useAuth();

  function handleLogout() {
    confirmActionToast('Log out of your account?', { confirmLabel: 'Log out', danger: true }, logout);
  }

  const initial = auth?.user?.name?.[0] || 'S';

  return (
    <div className="sp-shell sp-theme">
      <aside className="sp-sidebar">
        <div className="sp-sidebar-brand">
          <Wordmark variant="student" />
          {/* <div className="sub">Global Education</div> */}
        </div>
        <nav className="sp-nav">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `sp-nav-item ${isActive ? 'active' : ''}`}
            >
              <item.icon size={18} />
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="sp-sidebar-footer">
          <div className="sp-sidebar-user">
            <div className="avatar">{initial}</div>
            <div className="name">{auth?.user?.name}</div>
          </div>
          <div className="sp-sidebar-actions">
            <button type="button" onClick={handleLogout} title="Log out">
              <LogOut size={15} /> Log out
            </button>
          </div>
        </div>
      </aside>

      <div className="sp-topbar-mobile">
        <Wordmark variant="student" />
        <button type="button" className="theme-btn" onClick={handleLogout} title="Log out"><LogOut size={16} /></button>
      </div>

      <main className="sp-main">
        <div className="sp-page">
          <Outlet />
        </div>
      </main>

      <nav className="sp-bottom-nav">
        <div className="sp-bottom-nav-inner">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) => `sp-bottom-nav-item ${isActive ? 'active' : ''}`}
            >
              <item.icon size={18} />
              {item.label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
