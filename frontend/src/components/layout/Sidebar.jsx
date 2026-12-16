import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Circle,
  Clock3,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sun,
  User,
  UserCheck,
} from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { useTheme } from '../../hooks/useTheme.js';

export function BrandMark({ compact = false }) {
  return (
    <div className="flex items-center gap-2.5 min-w-0">
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="0 0 32 32"
        fill="none"
        className="w-7 h-7 shrink-0"
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="7" fill="var(--ff-elevated)" />
        <rect
          x="0.75"
          y="0.75"
          width="30.5"
          height="30.5"
          rx="6.25"
          stroke="var(--ff-border)"
          strokeWidth="1.5"
        />
        <path
          d="M9 10.5H23M9 16H19M9 21.5H14.5"
          stroke="var(--ff-accent)"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="21.5" cy="21" r="2.5" fill="var(--ff-success)" />
      </svg>
      {!compact && (
        <div className="min-w-0">
          <span className="block text-sm font-semibold tracking-tight text-[var(--ff-text)] truncate">
            FixFlow
          </span>
          <span className="block text-[11px] text-[var(--ff-text-muted)] truncate">
            Engineering Workspace
          </span>
        </div>
      )}
    </div>
  );
}

const PRIMARY_LINKS = [
  { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { to: '/issues', label: 'All Issues', icon: ListTodo, exact: true },
  { to: '/issues/my', label: 'My Issues', icon: UserCheck },
  { to: '/activity', label: 'Recent Activity', icon: Activity },
];

const QUICK_VIEWS = [
  { label: 'Open issues', query: '?status=open', icon: Circle, iconColor: 'text-sky-400' },
  { label: 'In progress', query: '?status=in_progress', icon: Clock3, iconColor: 'text-amber-400' },
  { label: 'Resolved', query: '?status=resolved', icon: CheckCircle2, iconColor: 'text-emerald-400' },
  { label: 'Critical issues', query: '?priority=critical', icon: AlertTriangle, iconColor: 'text-red-400' },
];

export function SidebarNavContent({ collapsed = false, onNavigate, onToggleCollapse }) {
  const { logout } = useAuth();
  const { isDark, toggleTheme } = useTheme();
  const location = useLocation();

  return (
    <div className="flex flex-col h-full bg-[var(--ff-sidebar)] border-r border-[var(--ff-border)] select-none">
      <div className="h-14 px-3 flex items-center justify-between border-b border-[var(--ff-border)]">
        <Link to="/dashboard" onClick={onNavigate} className="min-w-0 focus:outline-none">
          <BrandMark compact={collapsed} />
        </Link>
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-md text-[var(--ff-text-muted)] hover:text-[var(--ff-text)] hover:bg-[var(--ff-elevated)] cursor-pointer"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        )}
      </div>

      <div className="p-2.5">
        <Link
          to="/issues/new"
          onClick={onNavigate}
          className={`flex items-center justify-center gap-2 h-8 rounded-md bg-[var(--ff-primary)] hover:bg-[var(--ff-accent-hover)] text-white text-xs font-medium transition-colors ${
            collapsed ? 'px-0' : 'px-3'
          }`}
          title="New Issue"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          {!collapsed && <span>New Issue</span>}
        </Link>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 overflow-y-auto px-2 space-y-5 py-1">
        <ul className="space-y-0.5">
          {PRIMARY_LINKS.map((item) => {
            const Icon = item.icon;
            const isExactAllIssues =
              item.exact && location.pathname === '/issues' && !location.search;
            return (
              <li key={item.to}>
                <NavLink
                  to={item.to}
                  end={Boolean(item.exact)}
                  onClick={onNavigate}
                  title={item.label}
                  className={({ isActive }) => {
                    const active = item.exact ? isExactAllIssues : isActive;
                    return `flex items-center gap-2.5 px-2.5 h-8 rounded-md text-xs font-medium transition-colors ${
                      collapsed ? 'justify-center' : ''
                    } ${
                      active
                        ? 'bg-[var(--ff-accent-subtle)] text-[var(--ff-text)] border border-[var(--ff-accent)]/25'
                        : 'text-[var(--ff-text-secondary)] hover:text-[var(--ff-text)] hover:bg-[var(--ff-elevated)]'
                    }`;
                  }}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              </li>
            );
          })}
        </ul>

        {!collapsed && (
          <div>
            <p className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[var(--ff-text-muted)]">
              Quick Views
            </p>
            <ul className="space-y-0.5">
              {QUICK_VIEWS.map((view) => {
                const Icon = view.icon;
                const active = location.pathname === '/issues' && location.search === view.query;
                return (
                  <li key={view.query}>
                    <Link
                      to={`/issues${view.query}`}
                      onClick={onNavigate}
                      className={`flex items-center gap-2.5 px-2.5 h-8 rounded-md text-xs transition-colors ${
                        active
                          ? 'bg-[var(--ff-elevated)] text-[var(--ff-text)] font-medium'
                          : 'text-[var(--ff-text-secondary)] hover:text-[var(--ff-text)] hover:bg-[var(--ff-elevated)]'
                      }`}
                    >
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${view.iconColor}`} aria-hidden="true" />
                      <span className="truncate">{view.label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </nav>

      <div className="p-2 border-t border-[var(--ff-border)] space-y-0.5">
        <NavLink
          to="/profile"
          onClick={onNavigate}
          title="Profile"
          className={({ isActive }) =>
            `flex items-center gap-2.5 px-2.5 h-8 rounded-md text-xs font-medium transition-colors ${
              collapsed ? 'justify-center' : ''
            } ${
              isActive
                ? 'bg-[var(--ff-accent-subtle)] text-[var(--ff-text)]'
                : 'text-[var(--ff-text-secondary)] hover:text-[var(--ff-text)] hover:bg-[var(--ff-elevated)]'
            }`
          }
        >
          <User className="w-4 h-4 shrink-0" aria-hidden="true" />
          {!collapsed && <span>Profile</span>}
        </NavLink>

        <button
          type="button"
          onClick={toggleTheme}
          title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
          className={`w-full flex items-center gap-2.5 px-2.5 h-8 rounded-md text-xs font-medium text-[var(--ff-text-secondary)] hover:text-[var(--ff-text)] hover:bg-[var(--ff-elevated)] transition-colors cursor-pointer ${
            collapsed ? 'justify-center' : ''
          }`}
        >
          {isDark ? (
            <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
          ) : (
            <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
          )}
          {!collapsed && <span>{isDark ? 'Light theme' : 'Dark theme'}</span>}
        </button>

        <button
          type="button"
          onClick={() => {
            onNavigate?.();
            logout();
          }}
          title="Log out"
          className={`w-full flex items-center gap-2.5 px-2.5 h-8 rounded-md text-xs font-medium text-[var(--ff-text-secondary)] hover:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer ${
            collapsed ? 'justify-center' : ''
          }`}
        >
          <LogOut className="w-4 h-4 shrink-0" aria-hidden="true" />
          {!collapsed && <span>Log out</span>}
        </button>
      </div>
    </div>
  );
}
