import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Header } from './Header.jsx';
import { MobileNavigation } from './MobileNavigation.jsx';
import { SidebarNavContent } from './Sidebar.jsx';

const SIDEBAR_STORAGE_KEY = 'fixflow_sidebar_collapsed';

function resolvePageTitle(pathname) {
  if (pathname === '/dashboard') return 'Overview';
  if (pathname === '/issues') return 'All Issues';
  if (pathname === '/issues/my') return 'My Issues';
  if (pathname === '/issues/new') return 'Create Issue';
  if (/^\/issues\/[^/]+\/edit$/.test(pathname)) return 'Edit Issue';
  if (/^\/issues\/[^/]+$/.test(pathname)) return 'Issue Details';
  if (pathname === '/activity') return 'Recent Activity';
  if (pathname === '/profile') return 'Profile';
  return 'FixFlow';
}

export function AppLayout() {
  const { pathname } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(collapsed));
    } catch {
      // Ignore storage persistence errors
    }
  }, [collapsed]);

  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 1024px)');
    const closeOnDesktop = () => { if (desktop.matches) setMobileOpen(false); };
    desktop.addEventListener('change', closeOnDesktop);
    return () => desktop.removeEventListener('change', closeOnDesktop);
  }, []);

  const pageTitle = resolvePageTitle(pathname);

  return (
    <div className="min-h-screen flex bg-[var(--ff-bg)] text-[var(--ff-text)]">
      <aside
        className={`hidden lg:block shrink-0 transition-[width] duration-150 ${
          collapsed ? 'w-16' : 'w-60'
        }`}
      >
        <div className="sticky top-0 h-screen">
          <SidebarNavContent
            collapsed={collapsed}
            onToggleCollapse={() => setCollapsed((prev) => !prev)}
          />
        </div>
      </aside>

      <MobileNavigation isOpen={mobileOpen} onClose={() => setMobileOpen(false)} />

      <div className="flex-1 min-w-0 flex flex-col">
        <Header title={pageTitle} onOpenMobileMenu={() => setMobileOpen(true)} />
        <main className="flex-1 px-4 py-5 sm:px-6 lg:px-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
