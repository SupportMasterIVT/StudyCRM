import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useAuth } from './AuthContext';
import { getLeadStats } from '../api/leads';
import { listApplications } from '../api/applications';
import { listDocuments } from '../api/documents';
import { listCounselors } from '../api/counselors';
import { listAlerts } from '../api/alerts';
import { listNotifications } from '../api/notifications';

const CountsContext = createContext(null);

// Sidebar nav badge counts (Leads/Applications/Documents/Counselors/Alerts/Notifications),
// shared across the whole employee area so any page can trigger a refresh right after it
// creates or removes something — Layout only fetches once on mount otherwise, so
// badges would go stale the moment you add a lead without navigating away.
export function CountsProvider({ children }) {
  const { auth } = useAuth();
  const isEmployee = auth?.type === 'employee';
  const canEditConfig = !!auth?.user?.canEditConfig;
  const canSeeAll = !!auth?.user?.canSeeAll;
  const [counts, setCounts] = useState({ leads: null, applications: null, documents: null, counselors: null, alerts: null, notifications: null });

  const refresh = useCallback(() => {
    if (!isEmployee) return;
    getLeadStats().then((d) => setCounts((c) => ({ ...c, leads: d.total })));
    listApplications({ limit: 1 }).then((d) => setCounts((c) => ({ ...c, applications: d.total })));
    listDocuments().then((d) => setCounts((c) => ({ ...c, documents: d.documents.length })));
    if (canEditConfig) listCounselors().then((d) => setCounts((c) => ({ ...c, counselors: d.counselors.length })));
    // /api/alerts is canSeeAll-gated on the backend, same reasoning as the counselors
    // fetch above being independently gated by canEditConfig.
    if (canSeeAll) listAlerts({ status: 'Open' }).then((d) => setCounts((c) => ({ ...c, alerts: d.alerts.length })));
    // /api/notifications is personal, not permission-gated — every employee sees their own.
    listNotifications({ unread: 'true' }).then((d) => setCounts((c) => ({ ...c, notifications: d.notifications.length })));
  }, [isEmployee, canEditConfig, canSeeAll]);

  useEffect(refresh, [refresh]);

  return <CountsContext.Provider value={{ counts, refresh }}>{children}</CountsContext.Provider>;
}

export function useCounts() {
  const ctx = useContext(CountsContext);
  if (!ctx) throw new Error('useCounts must be used within CountsProvider');
  return ctx;
}
