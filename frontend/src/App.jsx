import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './app/AuthContext';
import { ToastProvider } from './components/ui/Toast';
import AppLayout from './layouts/AppLayout';

import LoginPage from './pages/LoginPage';
import PublicAdmissionPage from './pages/PublicAdmissionPage';
import SuperAdminDashboard from './pages/SuperAdminDashboard';
import DashboardPage from './pages/DashboardPage';
import ReportsAnalyticsPage from './pages/ReportsAnalyticsPage';
import AcademicsPage from './pages/AcademicsPage';
import AdmissionsPage from './pages/AdmissionsPage';
import StudentsPage from './pages/StudentsPage';
import FeesPage from './pages/FeesPage';
import AttendancePage from './pages/AttendancePage';
import ExamsPage from './pages/ExamsPage';
import CommunicationAutomationPage from './pages/CommunicationAutomationPage';
import ParentPortalPage from './pages/ParentPortalPage';
import StudentPortalPage from './pages/StudentPortalPage';
import SettingsPage from './pages/SettingsPage';
import AiTestsPage from './pages/AiTestsPage';
import TakeTestPage from './pages/TakeTestPage';
import WhiteLabelAppPage from './pages/WhiteLabelAppPage';

function ProtectedRoute({ children, roles, permission }) {
  const { user, loading, hasRole, hasPermission } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading CoachingOS...
      </div>
    );
  }

  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;

  if (roles && !hasRole(...roles)) {
    return <Navigate to="/" replace />;
  }

  if (permission && !hasPermission(permission)) {
    return <Navigate to="/" replace />;
  }

  return <AppLayout>{children}</AppLayout>;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" replace />;
  if (user.roles?.includes('super_admin')) return <Navigate to="/platform" replace />;
  if (user.roles?.includes('parent')) return <Navigate to="/parent-portal" replace />;
  if (user.roles?.includes('student')) return <Navigate to="/student-portal" replace />;
  return <Navigate to="/dashboard" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/apply/:tenantSlug" element={<PublicAdmissionPage />} />
            <Route path="/app/:tenantSlug" element={<WhiteLabelAppPage />} />
            <Route path="/" element={<HomeRedirect />} />

            <Route
              path="/platform"
              element={
                <ProtectedRoute roles={['super_admin']}>
                  <SuperAdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <DashboardPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/reports"
              element={
                <ProtectedRoute permission="analytics.view">
                  <ReportsAnalyticsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/academics"
              element={
                <ProtectedRoute permission="academics.view">
                  <AcademicsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admissions"
              element={
                <ProtectedRoute permission="admissions.view">
                  <AdmissionsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/students"
              element={
                <ProtectedRoute permission="students.view">
                  <StudentsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/fees"
              element={
                <ProtectedRoute permission="fees.view">
                  <FeesPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/attendance"
              element={
                <ProtectedRoute permission="attendance.view">
                  <AttendancePage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/exams"
              element={
                <ProtectedRoute permission="exams.view">
                  <ExamsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/ai-tests"
              element={
                <ProtectedRoute permission="exams.view">
                  <AiTestsPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/take-test/:testId"
              element={
                <ProtectedRoute>
                  <TakeTestPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/communication"
              element={
                <ProtectedRoute>
                  <CommunicationAutomationPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/parent-portal"
              element={
                <ProtectedRoute>
                  <ParentPortalPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/student-portal"
              element={
                <ProtectedRoute>
                  <StudentPortalPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/settings"
              element={
                <ProtectedRoute>
                  <SettingsPage />
                </ProtectedRoute>
              }
            />

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
