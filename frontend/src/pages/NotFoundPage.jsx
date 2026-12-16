import { ArrowLeft, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth.js';
import { Button } from '../components/ui/Button.jsx';

export function NotFoundPage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center bg-[var(--ff-bg)] text-[var(--ff-text)]">
      <div className="w-12 h-12 rounded-full bg-[var(--ff-elevated)] border border-[var(--ff-border)] flex items-center justify-center text-[var(--ff-text-muted)] mb-4">
        <Compass className="w-6 h-6" aria-hidden="true" />
      </div>
      <p className="text-xs font-mono uppercase tracking-wider text-[var(--ff-accent)]">404</p>
      <h1 className="mt-1 text-xl font-semibold">Page not found</h1>
      <p className="mt-1.5 max-w-md text-sm text-[var(--ff-text-secondary)]">
        The route you requested does not exist or may have moved.
      </p>
      <div className="mt-5">
        <Link to={isAuthenticated ? '/dashboard' : '/login'}>
          <Button variant="secondary" size="sm">
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            {isAuthenticated ? 'Back to dashboard' : 'Go to sign in'}
          </Button>
        </Link>
      </div>
    </div>
  );
}
