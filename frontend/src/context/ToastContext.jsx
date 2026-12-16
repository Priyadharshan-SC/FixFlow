import { createContext, useCallback, useContext, useRef, useState } from 'react';

export const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idCounter = useRef(0);
  const timersRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    ({ title, message, variant = 'info', duration = 4500 }) => {
      if (!message && !title) return null;

      let createdId = null;
      setToasts((prev) => {
        const duplicate = prev.find((t) => t.message === message && t.variant === variant);
        if (duplicate) {
          return prev;
        }
        idCounter.current += 1;
        createdId = `toast-${idCounter.current}`;
        return [...prev.slice(-3), { id: createdId, title, message, variant }];
      });

      if (createdId && duration > 0) {
        const timer = setTimeout(() => {
          timersRef.current.delete(createdId);
          setToasts((prev) => prev.filter((t) => t.id !== createdId));
        }, duration);
        timersRef.current.set(createdId, timer);
      }
      return createdId;
    },
    [],
  );

  return (
    <ToastContext.Provider value={{ toasts, showToast, dismissToast }}>
      {children}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
}
