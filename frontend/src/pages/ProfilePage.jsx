import { LogOut, Moon, Shield, Sun } from 'lucide-react';
import { Avatar } from '../components/ui/Avatar.jsx';
import { Badge } from '../components/ui/Badge.jsx';
import { Button } from '../components/ui/Button.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { useTheme } from '../hooks/useTheme.js';

export function ProfilePage() {
  const { user, logout } = useAuth();
  const { isDark, setTheme } = useTheme();

  return (
    <div className="max-w-2xl space-y-6">
      <section className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-6">
        <div className="flex flex-wrap items-center gap-4 pb-5 border-b border-[var(--ff-border)]">
          <Avatar name={user?.name} role={user?.role} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold text-[var(--ff-text)] truncate">
                {user?.name}
              </h2>
              <Badge className="bg-[var(--ff-accent-subtle)] text-[var(--ff-accent)] border-[var(--ff-accent)]/25 capitalize">
                <Shield className="w-3 h-3" aria-hidden="true" />
                {user?.role}
              </Badge>
            </div>
            <p className="text-sm text-[var(--ff-text-secondary)] truncate">{user?.email}</p>
          </div>
        </div>

        <dl className="mt-5 space-y-3 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-[var(--ff-text-muted)] text-xs">Account ID</dt>
            <dd className="font-mono text-xs text-[var(--ff-text)]">{user?.id}</dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-[var(--ff-text-muted)] text-xs">Role & Access</dt>
            <dd className="text-xs text-[var(--ff-text-secondary)] capitalize">
              {user?.role === 'admin'
                ? 'Administrator (issue assignment, priority updates, reopen, deletion, developer directory)'
                : 'Developer (create issues, edit own open issues, update assigned issue status, comment)'}
            </dd>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <dt className="text-[var(--ff-text-muted)] text-xs">Session Scope</dt>
            <dd className="text-xs text-[var(--ff-text-muted)]">
              Bearer JWT persisted in tab-scoped sessionStorage; validated via /api/auth/me
            </dd>
          </div>
        </dl>
      </section>

      <section className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-6 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-[var(--ff-text)]">Appearance</h3>
          <p className="text-xs text-[var(--ff-text-secondary)] mt-0.5">
            Choose between the dark developer workspace and light theme (persisted in localStorage).
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Button
            variant={isDark ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setTheme('dark')}
          >
            <Moon className="w-3.5 h-3.5" aria-hidden="true" />
            Dark theme
          </Button>
          <Button
            variant={!isDark ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setTheme('light')}
          >
            <Sun className="w-3.5 h-3.5" aria-hidden="true" />
            Light theme
          </Button>
        </div>
      </section>

      <section className="rounded-lg border border-[var(--ff-border)] bg-[var(--ff-surface)] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-[var(--ff-text)]">Sign out</h3>
          <p className="text-xs text-[var(--ff-text-secondary)] mt-0.5">
            Clears the access token from this browser tab immediately.
          </p>
        </div>
        <Button variant="dangerOutline" size="sm" onClick={logout}>
          <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
          Log out
        </Button>
      </section>
    </div>
  );
}
