import React, { createContext, useCallback, useContext, useState } from 'react'
import { CheckCircle2, AlertCircle, Info, X, RotateCcw } from 'lucide-react'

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
        {toasts.map((t) => {
          const accentBorder =
            t.variant === 'error'
              ? 'border-l-[#c0392b]'
              : t.variant === 'info'
                ? 'border-l-[#eaba32]'
                : 'border-l-[#17a589]'

          return (
            <div
              key={t.id}
              role="status"
              className={`flex items-center gap-3 rounded-[10px] border border-white/10 border-l-[3px] ${accentBorder} bg-[#1a1611] px-4 py-3 text-sm text-[#fafaf7] shadow-loagma-md transition-all`}
            >
              {t.variant === 'error' ? (
                <AlertCircle className="h-4 w-4 shrink-0 text-[#e57368]" />
              ) : t.variant === 'info' ? (
                <Info className="h-4 w-4 shrink-0 text-[#eaba32]" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#17a589]" />
              )}
              <span className="flex-1 font-medium leading-snug">{t.message}</span>
              {t.action && (
                <button
                  type="button"
                  onClick={() => {
                    t.action!.onClick()
                    dismiss(t.id)
                  }}
                  className="inline-flex items-center gap-1 rounded-[8px] px-2.5 py-1 text-xs font-semibold text-[#eaba32] hover:bg-[#eaba32]/15 transition-colors"
                >
                  <RotateCcw className="h-3 w-3" />
                  {t.action.label}
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(t.id)}
                className="rounded-[6px] p-1 text-[#d7cb75]/75 hover:bg-white/10 hover:text-[#fafaf7] transition-colors"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}
