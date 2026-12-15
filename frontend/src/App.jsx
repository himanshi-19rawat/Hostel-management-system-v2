import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { SocketProvider } from './context/SocketContext';
import Layout from './components/Layout';
import { LoadingSpinner } from './components/UI';

import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import UsersPage from './pages/admin/UsersPage';
import StudentsPage from './pages/admin/StudentsPage';
import RoomsPage from './pages/admin/RoomsPage';
import SettingsPage from './pages/admin/SettingsPage';
import AttendancePage from './pages/AttendancePage';
import FeesPage from './pages/FeesPage';
import RequestsPage from './pages/RequestsPage';
import GateLogsPage from './pages/GateLogsPage';
import MessPage from './pages/MessPage';
import MessMenuPage from './pages/MessMenuPage';
import ComplaintsPage from './pages/ComplaintsPage';
import NoticesPage from './pages/NoticesPage';
import TqmPage from './pages/TqmPage';
import InventoryPage from './pages/InventoryPage';
import VisitorsPage from './pages/VisitorsPage';
import SosAlertsPage from './pages/SosAlertsPage';
import QrScannerPage from './pages/QrScannerPage';
import IdCardPage from './pages/IdCardPage';
import PerformancePage from './pages/PerformancePage';
import SearchPage from './pages/SearchPage';

function ProtectedRoute({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) return <LoadingSpinner text="Verifying session..." />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  return <Layout>{children}</Layout>;
}

function AppRoutes() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <LoginPage />} />
      <Route path="/dashboard" element={<ProtectedRoute><DashboardPage /></ProtectedRoute>} />

      {/* Admin Routes */}
      <Route path="/admin/users" element={<ProtectedRoute roles={['super_admin', 'admin']}><UsersPage /></ProtectedRoute>} />
      <Route path="/admin/students" element={<ProtectedRoute roles={['super_admin', 'admin']}><StudentsPage /></ProtectedRoute>} />
      <Route path="/admin/rooms" element={<ProtectedRoute roles={['super_admin', 'admin', 'warden']}><RoomsPage /></ProtectedRoute>} />
      <Route path="/admin/settings" element={<ProtectedRoute roles={['super_admin', 'admin']}><SettingsPage /></ProtectedRoute>} />

      {/* Upgraded & New Operational Modules */}
      <Route path="/attendance" element={<ProtectedRoute roles={['super_admin', 'admin', 'warden', 'student', 'parent']}><AttendancePage /></ProtectedRoute>} />
      <Route path="/fees" element={<ProtectedRoute roles={['super_admin', 'admin', 'warden', 'accountant', 'student', 'parent']}><FeesPage /></ProtectedRoute>} />
      <Route path="/requests" element={<ProtectedRoute roles={['super_admin', 'admin', 'warden', 'student', 'parent', 'security']}><RequestsPage /></ProtectedRoute>} />
      <Route path="/gate-logs" element={<ProtectedRoute roles={['super_admin', 'admin', 'warden', 'parent', 'security', 'student']}><GateLogsPage /></ProtectedRoute>} />
      <Route path="/mess" element={<ProtectedRoute roles={['super_admin', 'admin', 'warden', 'mess_manager']}><MessPage /></ProtectedRoute>} />
      <Route path="/mess-menu" element={<ProtectedRoute roles={['super_admin', 'admin', 'warden', 'mess_manager', 'student']}><MessMenuPage /></ProtectedRoute>} />
      <Route path="/complaints" element={<ProtectedRoute roles={['super_admin', 'admin', 'warden', 'mess_manager', 'maintenance_staff', 'student']}><ComplaintsPage /></ProtectedRoute>} />
      <Route path="/notices" element={<ProtectedRoute><NoticesPage /></ProtectedRoute>} />
      <Route path="/tqm" element={<ProtectedRoute roles={['super_admin', 'admin', 'warden', 'student', 'parent']}><TqmPage /></ProtectedRoute>} />
      <Route path="/inventory" element={<ProtectedRoute roles={['super_admin', 'admin', 'warden']}><InventoryPage /></ProtectedRoute>} />
      <Route path="/visitors" element={<ProtectedRoute roles={['super_admin', 'admin', 'warden', 'security', 'parent', 'student']}><VisitorsPage /></ProtectedRoute>} />
      <Route path="/sos" element={<ProtectedRoute roles={['super_admin', 'admin', 'warden', 'security', 'parent']}><SosAlertsPage /></ProtectedRoute>} />
      <Route path="/qr-scanner" element={<ProtectedRoute roles={['super_admin', 'admin', 'warden', 'security']}><QrScannerPage /></ProtectedRoute>} />
      <Route path="/id-card" element={<ProtectedRoute roles={['super_admin', 'admin', 'warden', 'student']}><IdCardPage /></ProtectedRoute>} />
      <Route path="/performance" element={<ProtectedRoute roles={['super_admin', 'admin', 'warden', 'student', 'parent']}><PerformancePage /></ProtectedRoute>} />
      <Route path="/search" element={<ProtectedRoute roles={['super_admin', 'admin', 'warden', 'security']}><SearchPage /></ProtectedRoute>} />

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <SocketProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </SocketProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
