import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { CheckCircle2, XCircle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

const styles = {
  success: { cls: 'border-emerald-500 text-emerald-700 dark:text-emerald-300', icon: CheckCircle2 },
  error: { cls: 'border-red-500 text-red-700 dark:text-red-300', icon: XCircle },
  info: { cls: 'border-blue-500 text-blue-700 dark:text-blue-300', icon: Info },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const remove = useCallback((id) => setToasts((list) => list.filter((x) => x.id !== id)), []);

  const push = useCallback(
    (type, message) => {
      const id = Date.now() + Math.random();
      setToasts((list) => [...list, { id, type, message }]);
      setTimeout(() => remove(id), 4500);
    },
    [remove]
  );

  const api = useMemo(
    () => ({
      success: (m) => push('success', m),
      error: (m) => push('error', m),
      info: (m) => push('info', m),
    }),
    [push]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="fixed right-4 top-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2">
        {toasts.map((toast) => {
          const { cls, icon: Icon } = styles[toast.type];
          return (
            <div
              key={toast.id}
              className={`flex items-start gap-3 rounded-lg border-l-4 bg-white p-3 shadow-lg dark:bg-slate-800 ${cls}`}
            >
              <Icon className="mt-0.5 h-5 w-5 shrink-0" />
              <p className="flex-1 text-sm text-slate-800 dark:text-slate-100">{toast.message}</p>
              <button onClick={() => remove(toast.id)} className="text-slate-400 hover:text-slate-600">
                <X className="h-4 w-4" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);