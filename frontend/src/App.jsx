import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './app/AuthContext';
import { ToastProvider } from './components/ui/Toast';
import AppLayout from './layouts/AppLayout';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const LandingPage = lazy(() => import('./pages/LandingPage'));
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
const InstituteWebsitePage = lazy(() => import('./pages/InstituteWebsitePage'));
const FacultyDashboardPage = lazy(() => import('./pages/FacultyDashboardPage'));
const ChatPage = lazy(() => import('./pages/ChatPage'));

const STAFF_ROLES = ['institute_owner', 'branch_admin', 'receptionist', 'teacher', 'accountant'];

function PageLoader() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
      Loading CoachingOS...
    </div>
  );
}

function ProtectedRoute({ children, roles, permission, anyPermission }) {
  const { user, loading, justLoggedOut, hasRole, hasPermission } = useAuth();
  const location = useLocation();

  if (loading) {
    return <PageLoader />;
  }

  if (!user) {
    return <Navigate to="/login" state={justLoggedOut ? null : { from: location.pathname }} replace />;
  }

  if (roles && !hasRole(...roles)) {
    return <Navigate to="/" replace />;
  }

  if (permission && !hasPermission(permission)) {
    return <Navigate to="/" replace />;
  }

  if (anyPermission && !anyPermission.some((p) => hasPermission(p))) {
    return <Navigate to="/" replace />;
  }

  return <AppLayout>{children}</AppLayout>;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <PageLoader />;
  if (!user) return <LandingPage />;
  if (user.roles?.includes('super_admin')) return <Navigate to="/platform" replace />;
  if (user.roles?.includes('parent')) return <Navigate to="/parent-portal" replace />;
  if (user.roles?.includes('student')) return <Navigate to="/student-portal" replace />;
  if (
    user.roles?.includes('teacher') &&
    !user.roles?.includes('institute_owner') &&
    !user.roles?.includes('branch_admin')
  ) {
    return <Navigate to="/faculty-dashboard" replace />;
  }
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
              <Route path="/site/:tenantSlug" element={<InstituteWebsitePage />} />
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
                  <ProtectedRoute roles={STAFF_ROLES}>
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/faculty-dashboard"
                element={
                  <ProtectedRoute roles={['teacher', 'institute_owner', 'branch_admin']}>
                    <FacultyDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/chat"
                element={
                  <ProtectedRoute roles={['student', 'teacher', 'institute_owner', 'branch_admin']}>
                    <ChatPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/reports"
                element={
                  <ProtectedRoute roles={STAFF_ROLES} permission="analytics.view">
                    <ReportsAnalyticsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/academics"
                element={
                  <ProtectedRoute roles={STAFF_ROLES} permission="academics.view">
                    <AcademicsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admissions"
                element={
                  <ProtectedRoute roles={STAFF_ROLES} permission="admissions.view">
                    <AdmissionsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/students"
                element={
                  <ProtectedRoute roles={STAFF_ROLES} permission="students.view">
                    <StudentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/fees"
                element={
                  <ProtectedRoute roles={STAFF_ROLES} permission="fees.view">
                    <FeesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/attendance"
                element={
                  <ProtectedRoute roles={STAFF_ROLES} permission="attendance.view">
                    <AttendancePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/exams"
                element={
                  <ProtectedRoute roles={STAFF_ROLES} permission="exams.view">
                    <ExamsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/ai-tests"
                element={
                  <ProtectedRoute roles={STAFF_ROLES} permission="exams.view">
                    <AiTestsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/take-test/:testId"
                element={
                  <ProtectedRoute roles={['student', 'institute_owner', 'branch_admin', 'teacher']}>
                    <TakeTestPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/communication"
                element={
                  <ProtectedRoute roles={STAFF_ROLES} anyPermission={['communication.view', 'automation.manage']}>
                    <CommunicationAutomationPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/parent-portal"
                element={
                  <ProtectedRoute roles={['parent', 'institute_owner', 'branch_admin', 'receptionist', 'teacher']}>
                    <ParentPortalPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/student-portal"
                element={
                  <ProtectedRoute roles={['student', 'institute_owner', 'branch_admin', 'teacher']}>
                    <StudentPortalPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute roles={['institute_owner', 'branch_admin']} anyPermission={['institute.manage', 'users.manage']}>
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
