import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCircle2, UserPlus, ArrowUpCircle } from 'lucide-react';
import { listNotifications, markNotificationRead, markAllNotificationsRead } from '../api/notifications';
import { useCounts } from '../context/CountsContext';

const TYPE_META = {
  Assignment: { icon: UserPlus, color: '#2563EB' },
  Escalation: { icon: ArrowUpCircle, color: '#DC2626' },
};

function TypeBadge({ type }) {
  const meta = TYPE_META[type] || TYPE_META.Assignment;
  const Icon = meta.icon;
  return (
    <span className="badge inline-flex items-center gap-1" style={{ background: `${meta.color}22`, color: meta.color }}>
      <Icon size={12} /> {type}
    </span>
  );
}

const FILTERS = [
  { value: 'unread', label: 'Unread' },
  { value: 'all', label: 'All' },
];

export default function Notifications() {
  const { refresh: refreshCounts } = useCounts();
  const [notifications, setNotifications] = useState(null);
  const [filter, setFilter] = useState('unread');

  function load() {
    listNotifications(filter === 'unread' ? { unread: 'true' } : {}).then((data) => setNotifications(data.notifications));
  }

  useEffect(load, [filter]);

  async function handleMarkRead(id) {
    await markNotificationRead(id);
    load();
    refreshCounts();
  }

  async function handleMarkAllRead() {
    await markAllNotificationsRead();
    load();
    refreshCounts();
  }

  return (
    <div>
      <div className="section-card">
        <div className="section-header">
          <h3>Notifications</h3>
          <button type="button" className="btn btn-secondary btn-sm" onClick={handleMarkAllRead}>
            Mark all read
          </button>
        </div>
        <div className="filter-bar">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              className={`filter-btn ${filter === f.value ? 'active' : ''}`}
              onClick={() => setFilter(f.value)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Type</th>
                <th>Notification</th>
                <th>Received</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {notifications === null && (
                <tr><td colSpan={5}><div className="empty-state"><p>Loading…</p></div></td></tr>
              )}
              {notifications?.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    <div className="empty-state">
                      <div className="icon"><Bell size={40} /></div>
                      <h3>No {filter === 'unread' ? 'unread ' : ''}notifications</h3>
                      <p>Nothing here right now.</p>
                    </div>
                  </td>
                </tr>
              )}
              {notifications?.map((n) => (
                <tr key={n._id}>
                  <td><TypeBadge type={n.type} /></td>
                  <td>
                    {n.entityId ? (
                      <Link to={`/leads/${n.entityId}`}><strong>{n.title}</strong></Link>
                    ) : (
                      <strong>{n.title}</strong>
                    )}
                    <div className="text-xs text-(--fg-muted)">{n.body}</div>
                  </td>
                  <td className="text-xs text-(--fg-muted)">{new Date(n.createdAt).toLocaleString()}</td>
                  <td>
                    {n.readAt ? (
                      <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--accent)' }}>
                        <CheckCircle2 size={12} /> Read
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5" style={{ color: 'var(--destructive)' }}>
                        <Bell size={12} /> Unread
                      </span>
                    )}
                  </td>
                  <td>
                    {!n.readAt && (
                      <button type="button" className="btn btn-sm btn-secondary" onClick={() => handleMarkRead(n._id)}>
                        Mark read
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
