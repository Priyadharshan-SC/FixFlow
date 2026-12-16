import { Loader2 } from 'lucide-react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { sanitizeInternalRedirect } from '../utils/validation.js';

export function ProtectedRoute({ children }) {
  const { isAuthenticated, isInitializing } = useAuth();
  const location = useLocation();

  if (isInitializing) {
    return (
      <div
        role="status"
        aria-label="Verifying session"
        className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[var(--ff-bg)] text-[var(--ff-text-secondary)]"
      >
        <Loader2 className="w-6 h-6 animate-spin text-[var(--ff-accent)]" aria-hidden="true" />
        <p className="text-sm">Loading workspace…</p>
      </div>
    );
  }

  if (!isAuthenticated) {
    const requestedPath = sanitizeInternalRedirect(`${location.pathname}${location.search}`, '/dashboard');
    return <Navigate to="/login" replace state={{ from: requestedPath }} />;
  }

  return children;
}
