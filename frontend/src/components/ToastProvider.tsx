import React, { createContext, useCallback, useContext, useState } from 'react'
import { CheckCircle2, AlertCircle, X, RotateCcw } from 'lucide-react'

export interface ToastAction {
  label: string
  onClick: () => void
}

interface ToastItem {
  id: number
  message: string
  variant: 'success' | 'error' | 'info'
  action?: ToastAction
}

interface ToastContextValue {
  pushToast: (
    message: string,
    variant?: 'success' | 'error' | 'info',
    action?: ToastAction
  ) => void
}

const ToastContext = createContext<ToastContextValue>({
  pushToast: () => undefined,
})

export function useToast() {
  return useContext(ToastContext)
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([])

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const pushToast = useCallback(
    (
      message: string,
      variant: 'success' | 'error' | 'info' = 'success',
      action?: ToastAction
    ) => {
      const id = Date.now() + Math.floor(Math.random() * 1000)
      setToasts((prev) => [...prev.slice(-3), { id, message, variant, action }])
      window.setTimeout(() => dismiss(id), 7000)
    },
    [dismiss]
  )

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-md">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`flex items-center gap-3 rounded-xl border px-4 py-3 shadow-lg backdrop-blur-sm text-sm transition-all ${
              t.variant === 'error'
                ? 'border-rose-200 bg-rose-50/95 text-rose-900'
                : 'border-slate-200 bg-white/95 text-slate-900'
            }`}
          >
            {t.variant === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
            )}
            <span className="flex-1 font-medium leading-snug">{t.message}</span>
            {t.action && (
              <button
                type="button"
                onClick={() => {
                  t.action!.onClick()
                  dismiss(t.id)
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
              >
                <RotateCcw className="h-3 w-3" />
                {t.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
