'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

const PENDING_TOAST_KEY = 'adicinemas_pending_toast';

const ToastContext = createContext(null);

export function queueToast(message, type = 'success', title = '') {
  if (typeof window === 'undefined' || !message) return;
  try {
    sessionStorage.setItem(
      PENDING_TOAST_KEY,
      JSON.stringify({ message, type, title, ts: Date.now() })
    );
  } catch {
    // Ignore storage failures
  }
}

const TYPE_STYLES = {
  success: {
    container: 'bg-zinc-950/95 border-emerald-500/40 text-white shadow-emerald-950/40',
    iconBg: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    accent: 'bg-emerald-500',
    defaultTitle: 'Success',
    symbol: '✓',
  },
  error: {
    container: 'bg-zinc-950/95 border-red-500/45 text-white shadow-red-950/40',
    iconBg: 'bg-red-500/20 text-red-300 border-red-500/40',
    accent: 'bg-red-500',
    defaultTitle: 'Error',
    symbol: '!',
  },
  info: {
    container: 'bg-zinc-950/95 border-sky-500/40 text-white shadow-sky-950/30',
    iconBg: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    accent: 'bg-sky-500',
    defaultTitle: 'Notice',
    symbol: 'i',
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message, type = 'info', title = '') => {
      if (!message) return;
      const normalizedType = TYPE_STYLES[type] ? type : 'info';
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      setToasts((prev) => [
        ...prev.slice(-3),
        { id, message: String(message), type: normalizedType, title },
      ]);

      const duration = normalizedType === 'error' ? 5200 : 3800;
      const timer = setTimeout(() => {
        dismissToast(id);
      }, duration);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  // Show queued cross-navigation toast (e.g., Login successful, Signed out)
  useEffect(() => {
    const t = setTimeout(() => {
      try {
        const raw = sessionStorage.getItem(PENDING_TOAST_KEY);
        if (!raw) return;
        sessionStorage.removeItem(PENDING_TOAST_KEY);
        const parsed = JSON.parse(raw);
        if (parsed?.message && Date.now() - (parsed.ts || 0) < 20000) {
          showToast(parsed.message, parsed.type || 'success', parsed.title || '');
        }
      } catch {
        // Ignore malformed pending toast
      }
    }, 0);
    return () => clearTimeout(t);
  }, [showToast]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const contextValue = useMemo(
    () => ({
      showToast,
      dismissToast,
      toast: {
        success: (msg, title = '') => showToast(msg, 'success', title),
        error: (msg, title = '') => showToast(msg, 'error', title),
        info: (msg, title = '') => showToast(msg, 'info', title),
        queue: queueToast,
      },
    }),
    [dismissToast, showToast]
  );

  return (
    <ToastContext.Provider value={contextValue}>
      {children}

      {/* Global Toast Notification Stack */}
      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed top-20 right-4 left-4 sm:left-auto sm:w-[360px] z-[100] flex flex-col gap-2.5 pointer-events-none"
        >
          {toasts.map((item) => {
            const style = TYPE_STYLES[item.type] || TYPE_STYLES.info;
            return (
              <div
                key={item.id}
                role="status"
                className={`animate-toast-in pointer-events-auto relative overflow-hidden rounded-2xl border backdrop-blur-xl shadow-2xl p-3.5 pr-9 flex items-start gap-3 ${style.container}`}
              >
                <span
                  className={`absolute left-0 top-0 bottom-0 w-1 ${style.accent}`}
                  aria-hidden="true"
                />
                <span
                  className={`mt-0.5 w-6 h-6 rounded-full border flex items-center justify-center text-xs font-black shrink-0 ${style.iconBg}`}
                >
                  {style.symbol}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-400">
                    {item.title || style.defaultTitle}
                  </p>
                  <p className="text-xs font-semibold text-zinc-100 leading-snug break-words mt-0.5">
                    {item.message}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(item.id)}
                  aria-label="Dismiss notification"
                  className="absolute top-2.5 right-2.5 text-zinc-500 hover:text-white text-xs w-6 h-6 rounded-lg hover:bg-white/10 flex items-center justify-center cursor-pointer transition"
                >
                  ✕
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
}

const FALLBACK_CONTEXT = {
  showToast: () => {},
  dismissToast: () => {},
  toast: {
    success: () => {},
    error: () => {},
    info: () => {},
    queue: queueToast,
  },
};

export function useToast() {
  return useContext(ToastContext) || FALLBACK_CONTEXT;
}
