import { createContext, useContext, useState, useCallback, type ReactNode } from 'react';

type ToastType = 'success' | 'error' | 'levelup';

interface ToastItem {
  id: string;
  msg: string;
  type: ToastType;
  icon: string;
}

type PushFn = (msg: string, type?: ToastType, icon?: string) => void;

const ToastCtx = createContext<PushFn>(() => {});

export function useToast(): PushFn {
  return useContext(ToastCtx);
}

const ICONS: Record<ToastType, string> = {
  success: '✅',
  error: '⚠️',
  levelup: '⭐'
};

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const push = useCallback<PushFn>((msg, type = 'success', icon) => {
    const id = crypto.randomUUID();
    setToasts((t) => [...t, { id, msg, type, icon: icon ?? ICONS[type] }]);
    setTimeout(() => {
      setToasts((t) => t.filter((x) => x.id !== id));
    }, 3600);
  }, []);

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toast-stack">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type}`}>
            <span className="icon">{t.icon}</span>
            <span>{t.msg}</span>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
