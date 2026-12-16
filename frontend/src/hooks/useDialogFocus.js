import { useEffect, useRef } from 'react';

export function useDialogFocus(open) {
  const ref = useRef(null);
  useEffect(() => {
    const panel = ref.current;
    if (!open || !panel) return undefined;
    const opener = document.activeElement;
    panel.focus();
    function cycle(event) {
      if (event.key !== 'Tab') return;
      const items = panel.querySelectorAll('a[href], button:enabled, input:enabled, select:enabled, textarea:enabled');
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!first || active === panel || !panel.contains(active) ||
          active === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
    document.addEventListener('keydown', cycle);
    return () => {
      document.removeEventListener('keydown', cycle);
      opener?.focus();
    };
  }, [open]);
  return ref;
}
