import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useLanguage } from './LanguageContext';

export type ToastType = 'success' | 'info' | 'error';

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { lang } = useLanguage();
  const isArabic = lang === 'ar';
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = 'info') => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
      setTimeout(() => removeToast(id), 4000);
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 bottom-[calc(5.5rem_+_env(safe-area-inset-bottom))] z-[100] mx-auto flex max-w-sm flex-col gap-2 sm:inset-x-auto sm:bottom-4 sm:end-4"
      >
        {toasts.map((toast) => {
          const icon =
            toast.type === 'success' ? (
              <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--accent)]" />
            ) : toast.type === 'error' ? (
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-400" />
            ) : (
              <Info className="h-5 w-5 shrink-0 text-[var(--text-secondary)]" />
            );

          return (
            <div
              key={toast.id}
              className="pointer-events-auto flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white/95 px-4 py-3 text-sm font-medium text-slate-900 shadow-xl backdrop-blur-md dark:border-white/15 dark:bg-[#111827]/95 dark:text-slate-100"
            >
              {icon}
              <span className="flex-1 text-start">{toast.message}</span>
              <button
                type="button"
                onClick={() => removeToast(toast.id)}
                aria-label={isArabic ? 'إغلاق الإشعار' : 'Dismiss notification'}
                className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-white/10 dark:hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
};

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
