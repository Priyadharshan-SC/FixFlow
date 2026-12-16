import { useDialogFocus } from '../../hooks/useDialogFocus.js';
import { useEffect } from 'react';
import { X } from 'lucide-react';
import { SidebarNavContent } from './Sidebar.jsx';

export function MobileNavigation({ isOpen, onClose }) {
  const panel = useDialogFocus(isOpen);
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) {
    return null;
  }

  return (
    <div
      className="fixed inset-0 z-50 lg:hidden flex bg-black/65"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div ref={panel} tabIndex={-1} role="dialog" aria-modal="true" aria-label="Navigation" className="overflow-y-auto relative w-64 max-w-[80vw] h-full bg-[var(--ff-sidebar)] shadow-xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close navigation menu"
          className="absolute top-3.5 right-3 z-10 p-1 rounded-md text-[var(--ff-text-muted)] hover:text-[var(--ff-text)] hover:bg-[var(--ff-elevated)] cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
        <SidebarNavContent collapsed={false} onNavigate={onClose} />
      </div>
    </div>
  );
}
