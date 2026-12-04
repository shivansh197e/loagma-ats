import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, ExternalLink, Mail, X } from 'lucide-react'
import type { EmailLog } from '../types/ats'
import { formatDateTime } from '../utils/format'

interface EmailOutboxDrawerProps {
  open: boolean
  logs: EmailLog[]
  isLoading: boolean
  onClose: () => void
  onOpenApplication: (appId: string) => void
}

export function EmailOutboxDrawer({
  open,
  logs,
  isLoading,
  onClose,
  onOpenApplication,
}: EmailOutboxDrawerProps) {
  const [triggerFilter, setTriggerFilter] = useState('')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = triggerFilter.trim().toLowerCase()
    if (!q) return logs
    return logs.filter(
      (log) =>
        log.trigger_type.toLowerCase().includes(q) ||
        log.recipient_email.toLowerCase().includes(q) ||
        log.subject.toLowerCase().includes(q)
    )
  }, [logs, triggerFilter])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/35 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-xl flex-col bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Mail className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Simulated Email Outbox ({logs.length})
              </h2>
              <p className="text-xs text-slate-500">
                Transactional log of candidate emails (zero SMTP required).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-slate-100 px-5 py-3">
          <input
            type="text"
            value={triggerFilter}
            onChange={(e) => setTriggerFilter(e.target.value)}
            placeholder="Filter by recipient, subject, or trigger (e.g. Offer, Rejected)..."
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
          {isLoading ? (
            <div className="p-8 text-center text-xs text-slate-500">Loading email logs...</div>
          ) : filtered.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              No simulated emails match your filter.
            </div>
          ) : (
            filtered.map((log) => {
              const isOpen = expandedId === log.id
              return (
                <div key={log.id} className="px-5 py-3.5 hover:bg-slate-50/60">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isOpen ? null : log.id)}
                    className="flex w-full items-start justify-between gap-3 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200">
                          {log.delivery_status}
                        </span>
                        <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {log.trigger_type}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {formatDateTime(log.created_at)}
                        </span>
                      </div>
                      <div className="mt-1 truncate text-xs font-semibold text-slate-900">
                        {log.subject}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        To: {log.applicant_name ? `${log.applicant_name} <${log.recipient_email}>` : log.recipient_email}
                        {log.job_title ? ` · ${log.job_title}` : ''}
                      </div>
                    </div>
                    {isOpen ? (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-400 mt-1" />
                    ) : (
                      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 mt-1" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="mt-3 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                      <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-700">
                        {log.body_text}
                      </pre>
                      <div className="flex items-center justify-between border-t border-slate-200 pt-2 text-[11px] text-slate-500">
                        <span>Triggered by {log.actor_name}</span>
                        <button
                          type="button"
                          onClick={() => {
                            onOpenApplication(log.application_id)
                            onClose()
                          }}
                          className="inline-flex items-center gap-1 font-medium text-indigo-600 hover:text-indigo-800"
                        >
                          Open Candidate
                          <ExternalLink className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
