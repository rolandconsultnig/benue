import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuthStore } from './store/auth';
import { useRealtime } from './api/realtime';
import Layout from './components/Layout';
import PublicPortal from './pages/PublicPortal';
import LoginPage from './pages/Login';
import ChangePasswordPage from './pages/ChangePassword';
import OperationsDashboard from './pages/OperationsDashboard';
import LiveMapPage from './pages/LiveMap';
import TriagePage from './pages/Triage';
import IncidentDetailPage from './pages/IncidentDetail';
import IntelligenceFeed from './pages/IntelligenceFeed';
import AnalyticsPage from './pages/Analytics';
import RespondersPage from './pages/Responders';
import SituationMonitor from './pages/SituationMonitor';
import C2VideoWall from './pages/C2VideoWall';
import PlaybookEngine from './pages/PlaybookEngine';
import StaffManagementPage from './pages/StaffManagement';
import MonitoringHub from './pages/MonitoringHub';
import MonitoringSystem from './pages/MonitoringSystem';

function ProtectedLayout() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  useRealtime();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (useAuthStore.getState().user?.mustChangePassword) return <Navigate to="/change-password" replace />;
  return <Layout />;
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  useRealtime();
  if (!isAuthenticated) return <Navigate to="/login" replace />;
  if (useAuthStore.getState().user?.mustChangePassword) return <Navigate to="/change-password" replace />;
  return <>{children}</>;
}

export default function App() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  return (
    <Routes>
      {/* Public Landing & Citizen Early Warning Portal */}
      <Route path="/" element={<PublicPortal />} />
      <Route path="/portal" element={<PublicPortal />} />

      {/* Operator Authentication */}
      <Route path="/login" element={isAuthenticated ? <Navigate to={useAuthStore.getState().user?.mustChangePassword ? '/change-password' : '/app'} replace /> : <LoginPage />} />
      <Route path="/change-password" element={isAuthenticated ? <ChangePasswordPage /> : <Navigate to="/login" replace />} />

      {/* Full-screen C2 Video Wall — no sidebar layout */}
      <Route path="/c2" element={<ProtectedRoute><C2VideoWall /></ProtectedRoute>} />
      <Route path="/monitor" element={<ProtectedRoute><SituationMonitor /></ProtectedRoute>} />

      {/* Monitoring system display windows — one system per window */}
      <Route path="/systems/:systemId" element={<ProtectedRoute><MonitoringSystem /></ProtectedRoute>} />

      {/* Authenticated C2 Situation Room Console */}
      <Route element={<ProtectedLayout />}>
        <Route path="/app" element={<OperationsDashboard />} />
        <Route path="/map" element={<LiveMapPage />} />
        <Route path="/intel" element={<IntelligenceFeed />} />
        <Route path="/triage" element={<TriagePage />} />
        <Route path="/incidents/:id" element={<IncidentDetailPage />} />
        <Route path="/analytics" element={<AnalyticsPage />} />
        <Route path="/responders" element={<RespondersPage />} />
        <Route path="/playbook" element={<PlaybookEngine />} />
        <Route path="/staff" element={<StaffManagementPage />} />
        <Route path="/systems" element={<MonitoringHub />} />
      </Route>

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
