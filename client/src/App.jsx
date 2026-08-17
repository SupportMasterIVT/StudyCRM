import { Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CountsProvider } from './context/CountsContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import StudentLayout from './components/StudentLayout';

import EmployeeLogin from './pages/EmployeeLogin';
import AgentPartnerSignup from './pages/AgentPartnerSignup';
import StudentLogin from './pages/StudentLogin';
import StudentRegister from './pages/StudentRegister';
import StudentVerifyEmail from './pages/StudentVerifyEmail';
import StudentDashboard from './pages/StudentDashboard';
import StudentApplications from './pages/StudentApplications';
import StudentDocuments from './pages/StudentDocuments';
import StudentProfile from './pages/StudentProfile';
import Dashboard from './pages/Dashboard';
import Leads from './pages/Leads';
import LeadNew from './pages/LeadNew';
import LeadDetail from './pages/LeadDetail';
import AgentLeadDetail from './pages/AgentLeadDetail';
import Applications from './pages/Applications';
import ApplicationDetail from './pages/ApplicationDetail';
import Documents from './pages/Documents';
import Counselors from './pages/Counselors';
import PendingApprovals from './pages/PendingApprovals';
import EditRequestQueue from './pages/EditRequestQueue';
import ConfigurationManagement from './pages/ConfigurationManagement';
import TrackerProgrammeImport from './pages/TrackerProgrammeImport';
import Students from './pages/Students';
import Reports from './pages/Reports';
import ChurnedLeads from './pages/ChurnedLeads';
import DuplicateQueue from './pages/DuplicateQueue';
import Alerts from './pages/Alerts';
import Notifications from './pages/Notifications';
import Finance from './pages/Finance';
import Referrals from './pages/Referrals';
import CommunicationTemplates from './pages/CommunicationTemplates';

// Any role without canOwnLeads (Agent, Partner, and now Digital_TTL — Chunk 13) never
// owns, changes stage on, or directly edits a lead (15_BLUEPRINT_ALERTS_ROLES.md,
// addendum 2026-07-30) — a much smaller read-only page than the counselor/manager
// LeadDetail, picked here rather than reworking that large existing page to branch
// internally.
function LeadDetailRoute() {
  const { auth } = useAuth();
  const readOnly = !auth?.user?.canOwnLeads;
  return readOnly ? <AgentLeadDetail /> : <LeadDetail />;
}

export default function App() {
  return (
    <AuthProvider>
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: 'var(--bg-card)',
            color: 'var(--fg)',
            border: '1px solid var(--border)',
            fontSize: '0.8125rem',
          },
          success: { iconTheme: { primary: 'var(--accent)', secondary: 'white' } },
          error: { iconTheme: { primary: 'var(--destructive)', secondary: 'white' } },
        }}
      />
      <CountsProvider>
        <Routes>
          <Route path="/login" element={<EmployeeLogin />} />
          <Route path="/signup/agent-partner" element={<AgentPartnerSignup />} />
          <Route path="/student/login" element={<StudentLogin />} />
          <Route path="/student/register" element={<StudentRegister />} />
          <Route path="/student/verify-email" element={<StudentVerifyEmail />} />
          <Route
            element={
              <ProtectedRoute allow={['student']}>
                <StudentLayout />
              </ProtectedRoute>
            }
          >
            <Route path="/student" element={<StudentDashboard />} />
            <Route path="/student/applications" element={<StudentApplications />} />
            <Route path="/student/documents" element={<StudentDocuments />} />
            <Route path="/student/profile" element={<StudentProfile />} />
          </Route>

          <Route
            element={
              <ProtectedRoute allow={['employee']}>
                <Layout />
              </ProtectedRoute>
            }
          >
            <Route path="/" element={<Dashboard />} />
            <Route path="/leads" element={<Leads />} />
            <Route path="/leads/new" element={<LeadNew />} />
            <Route path="/leads/:id" element={<LeadDetailRoute />} />
            <Route path="/applications" element={<Applications />} />
            <Route path="/applications/:id" element={<ApplicationDetail />} />
            <Route path="/documents" element={<Documents />} />
            <Route path="/counselors" element={<Counselors />} />
            <Route path="/counselors/:id" element={<Counselors />} />
            <Route path="/pending-approvals" element={<PendingApprovals />} />
            <Route path="/edit-requests" element={<EditRequestQueue />} />
            <Route path="/configuration" element={<ConfigurationManagement />} />
            <Route path="/tracker/programmes/import" element={<TrackerProgrammeImport />} />
            <Route path="/students" element={<Students />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/churned" element={<ChurnedLeads />} />
            <Route path="/duplicates" element={<DuplicateQueue />} />
            <Route path="/alerts" element={<Alerts />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/finance" element={<Finance />} />
            <Route path="/referrals" element={<Referrals />} />
            <Route path="/communication-templates" element={<CommunicationTemplates />} />
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </CountsProvider>
    </AuthProvider>
  );
}
