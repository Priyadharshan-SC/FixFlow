import { Loader2 } from 'lucide-react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { ActivityPage } from '../pages/ActivityPage.jsx';
import { CreateIssuePage } from '../pages/CreateIssuePage.jsx';
import { lazy, Suspense } from 'react';
import { EditIssuePage } from '../pages/EditIssuePage.jsx';
import { IssueDetailPage } from '../pages/IssueDetailPage.jsx';
import { IssuesPage } from '../pages/IssuesPage.jsx';
import { LoginPage } from '../pages/LoginPage.jsx';
import { MyIssuesPage } from '../pages/MyIssuesPage.jsx';
import { NotFoundPage } from '../pages/NotFoundPage.jsx';
import { ProfilePage } from '../pages/ProfilePage.jsx';
import { RegisterPage } from '../pages/RegisterPage.jsx';
import { ProtectedRoute } from './ProtectedRoute.jsx';
import { PublicRoute } from './PublicRoute.jsx';

const DashboardPage = lazy(() => import('../pages/DashboardPage.jsx').then(module => ({ default: module.DashboardPage })));

function RootLandingRedirect() {
  const { isAuthenticated, isInitializing } = useAuth();
  if (isInitializing) {
    return (
      <div
        role="status"
        aria-label="Loading workspace"
        className="min-h-screen flex items-center justify-center bg-[var(--ff-bg)] text-[var(--ff-text-secondary)]"
      >
        <Loader2 className="w-6 h-6 animate-spin text-[var(--ff-accent)]" aria-hidden="true" />
      </div>
    );
  }
  return <Navigate to={isAuthenticated ? '/dashboard' : '/login'} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootLandingRedirect />} />

      <Route
        path="/login"
        element={
          <PublicRoute>
            <LoginPage />
          </PublicRoute>
        }
      />
      <Route
        path="/register"
        element={
          <PublicRoute>
            <RegisterPage />
          </PublicRoute>
        }
      />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={
          <Suspense fallback={<p role="status">Loading dashboard…</p>}>
            <DashboardPage />
          </Suspense>
        } />
        <Route path="/issues" element={<IssuesPage />} />
        <Route path="/issues/my" element={<MyIssuesPage />} />
        <Route path="/issues/new" element={<CreateIssuePage />} />
        <Route path="/issues/:id" element={<IssueDetailPage />} />
        <Route path="/issues/:id/edit" element={<EditIssuePage />} />
        <Route path="/activity" element={<ActivityPage />} />
        <Route path="/profile" element={<ProfilePage />} />
      </Route>

      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}
