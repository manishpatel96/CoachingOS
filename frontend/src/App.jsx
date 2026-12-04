import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './app/AuthContext';
import { ToastProvider } from './components/ui/Toast';
import AppLayout from './layouts/AppLayout';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const ActivateAccountPage = lazy(() => import('./pages/ActivateAccountPage'));
const PublicAdmissionPage = lazy(() => import('./pages/PublicAdmissionPage'));
const SuperAdminDashboard = lazy(() => import('./pages/SuperAdminDashboard'));
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const ReportsAnalyticsPage = lazy(() => import('./pages/ReportsAnalyticsPage'));
const AcademicsPage = lazy(() => import('./pages/AcademicsPage'));
const AdmissionsPage = lazy(() => import('./pages/AdmissionsPage'));
const StudentsPage = lazy(() => import('./pages/StudentsPage'));
const FeesPage = lazy(() => import('./pages/FeesPage'));
const AttendancePage = lazy(() => import('./pages/AttendancePage'));
const ExamsPage = lazy(() => import('./pages/ExamsPage'));
const CommunicationAutomationPage = lazy(() => import('./pages/CommunicationAutomationPage'));
const ParentPortalPage = lazy(() => import('./pages/ParentPortalPage'));
const StudentPortalPage = lazy(() => import('./pages/StudentPortalPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const AiTestsPage = lazy(() => import('./pages/AiTestsPage'));
const TakeTestPage = lazy(() => import('./pages/TakeTestPage'));
const WhiteLabelAppPage = lazy(() => import('./pages/WhiteLabelAppPage'));

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
      Loading CoachingOS...
    </div>
  );
}

function ProtectedRoute({ children, roles, permission }) {
  const { user, loading, hasRole, hasPermission } = useAuth();
  const location = useLocation();

  if (loading) {
    return <PageLoader />;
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
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/activate-account" element={<ActivateAccountPage />} />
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
          </Suspense>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
