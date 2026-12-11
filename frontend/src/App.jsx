import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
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
import ComplaintsPage from './pages/ComplaintsPage';
import NoticesPage from './pages/NoticesPage';
import TqmPage from './pages/TqmPage';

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
      <Route path="/admin/users" element={<ProtectedRoute roles={['admin']}><UsersPage /></ProtectedRoute>} />
      <Route path="/admin/students" element={<ProtectedRoute roles={['admin']}><StudentsPage /></ProtectedRoute>} />
      <Route path="/admin/rooms" element={<ProtectedRoute roles={['admin']}><RoomsPage /></ProtectedRoute>} />
      <Route path="/admin/settings" element={<ProtectedRoute roles={['admin']}><SettingsPage /></ProtectedRoute>} />

      {/* Shared / Role-Scoped Operational Modules */}
      <Route path="/attendance" element={<ProtectedRoute roles={['admin', 'warden', 'student']}><AttendancePage /></ProtectedRoute>} />
      <Route path="/fees" element={<ProtectedRoute roles={['admin', 'warden', 'student']}><FeesPage /></ProtectedRoute>} />
      <Route path="/requests" element={<ProtectedRoute roles={['admin', 'warden', 'student', 'parent']}><RequestsPage /></ProtectedRoute>} />
      <Route path="/gate-logs" element={<ProtectedRoute roles={['admin', 'warden', 'parent', 'security', 'student']}><GateLogsPage /></ProtectedRoute>} />
      <Route path="/mess" element={<ProtectedRoute roles={['admin', 'warden']}><MessPage /></ProtectedRoute>} />
      <Route path="/complaints" element={<ProtectedRoute roles={['admin', 'warden', 'student']}><ComplaintsPage /></ProtectedRoute>} />
      <Route path="/notices" element={<ProtectedRoute><NoticesPage /></ProtectedRoute>} />
      <Route path="/tqm" element={<ProtectedRoute roles={['admin', 'warden', 'student', 'parent']}><TqmPage /></ProtectedRoute>} />

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
