import { useEffect, useRef, useState } from 'react';
import { LogOut, Menu, Plus, Search, User } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth.js';
import { Avatar } from '../ui/Avatar.jsx';
import { Button } from '../ui/Button.jsx';

export function Header({ title, onOpenMobileMenu }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [searchValue, setSearchValue] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  const searchInputRef = useRef(null);
  const menuContainerRef = useRef(null);

  useEffect(() => {
    const handleKeyDown = (event) => {
      if (document.querySelector('[aria-modal="true"]')) return;
      if (event.key === 'Escape' && menuOpen) {
        setMenuOpen(false);
        menuContainerRef.current?.querySelector('button')?.focus();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        if (!searchInputRef.current?.getClientRects().length) return;
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(event.target)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = searchValue.trim();
    if (trimmed) {
      navigate(`/issues?search=${encodeURIComponent(trimmed)}`);
    } else {
      navigate('/issues');
    }
  };

  return (
    <header className="h-14 px-4 sm:px-6 flex items-center justify-between gap-3 border-b border-[var(--ff-border)] bg-[var(--ff-surface)] shrink-0">
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden p-1.5 rounded-md text-[var(--ff-text-secondary)] hover:text-[var(--ff-text)] hover:bg-[var(--ff-elevated)] cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>
        <h1 className="text-sm sm:text-base font-semibold text-[var(--ff-text)] truncate">
          {title}
        </h1>
      </div>

      <div className="flex items-center gap-2.5">
        <form onSubmit={handleSearchSubmit} className="hidden sm:flex items-center relative">
          <Search
            className="w-3.5 h-3.5 text-[var(--ff-text-muted)] absolute left-2.5 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchValue}
            onChange={(e) => setSearchValue(e.target.value)}
            placeholder="Search issues… (Ctrl+K)"
            aria-label="Global issue search"
            className="w-52 md:w-64 h-8 pl-8 pr-3 text-xs rounded-md bg-[var(--ff-bg)] text-[var(--ff-text)] placeholder:text-[var(--ff-text-muted)] border border-[var(--ff-border)] focus:border-[var(--ff-accent)] transition-colors"
          />
        </form>

        <Link to="/issues/new" className="hidden sm:inline-flex">
          <Button size="sm" variant="secondary">
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Issue</span>
          </Button>
        </Link>

        <div ref={menuContainerRef} className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label="User menu"
            className="flex items-center gap-2 p-1 pr-2 rounded-md hover:bg-[var(--ff-elevated)] border border-transparent hover:border-[var(--ff-border)] transition-colors cursor-pointer"
          >
            <Avatar name={user?.name} role={user?.role} size="sm" />
            <span className="hidden md:inline text-xs font-medium text-[var(--ff-text)] max-w-28 truncate">
              {user?.name}
            </span>
          </button>

          {menuOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-1.5 w-52 rounded-lg bg-[var(--ff-elevated)] border border-[var(--ff-border)] shadow-lg py-1.5 z-40"
            >
              <div className="px-3 py-1.5 border-b border-[var(--ff-border)]">
                <p className="text-xs font-medium text-[var(--ff-text)] truncate">{user?.name}</p>
                <p className="text-[11px] text-[var(--ff-text-muted)] truncate capitalize">
                  {user?.role}
                </p>
              </div>
              <Link
                role="menuitem"
                to="/profile"
                onClick={() => setMenuOpen(false)}
                className="flex items-center gap-2 px-3 py-1.5 text-xs text-[var(--ff-text-secondary)] hover:text-[var(--ff-text)] hover:bg-[var(--ff-surface)]"
              >
                <User className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Profile</span>
              </Link>
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  logout();
                }}
                className="w-full flex items-center gap-2 px-3 py-1.5 text-xs text-[var(--ff-text-secondary)] hover:text-red-400 hover:bg-red-500/10 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Log out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
