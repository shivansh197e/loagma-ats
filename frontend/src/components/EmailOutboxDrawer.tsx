import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, ExternalLink, Mail, Search, X } from 'lucide-react'
import type { EmailLog } from '../types/ats'
import { formatDateTime } from '../utils/format'

interface EmailOutboxDrawerProps {
  open: boolean
  logs: EmailLog[]
  isLoading: boolean
  onClose: () => void
  onOpenApplication: (appId: string) => void
}

type TriggerCategory = 'all' | 'applied' | 'stage' | 'manual'

const TRIGGER_CHIPS: Array<{ key: TriggerCategory; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'applied', label: 'Applied' },
  { key: 'stage', label: 'Stage Change' },
  { key: 'manual', label: 'Manual' },
]

function matchesTriggerCategory(triggerType: string, category: TriggerCategory): boolean {
  if (category === 'all') return true
  if (category === 'applied') return triggerType === 'APPLICATION_SUBMITTED'
  if (category === 'stage') return triggerType.startsWith('STAGE_MOVE:')
  return triggerType === 'MANUAL'
}

export function EmailOutboxDrawer({
  open,
  logs,
  isLoading,
  onClose,
  onOpenApplication,
}: EmailOutboxDrawerProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [triggerCategory, setTriggerCategory] = useState<TriggerCategory>('all')
  const [expandedId, setExpandedId] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return logs.filter((log) => {
      if (!matchesTriggerCategory(log.trigger_type, triggerCategory)) return false
      if (!q) return true
      return (
        log.trigger_type.toLowerCase().includes(q) ||
        log.recipient_email.toLowerCase().includes(q) ||
        (log.applicant_name ?? '').toLowerCase().includes(q) ||
        (log.job_title ?? '').toLowerCase().includes(q) ||
        log.subject.toLowerCase().includes(q)
      )
    })
  }, [logs, searchQuery, triggerCategory])

  if (!open) return null

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose()
        }
      }}
      className="fixed inset-0 z-40 flex justify-end bg-[#1a1611]/45 backdrop-blur-[2px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="email-outbox-title"
        className="flex h-full w-full flex-col bg-white shadow-loagma-drawer sm:w-[480px] md:w-[540px]"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#e8e4d4] bg-[radial-gradient(ellipse_at_top_right,_rgba(234,186,50,0.14),_#faf7ec_55%,_#ffffff_100%)] px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] border border-[#702003]/15 bg-[#fbeae5] text-[#702003]">
              <Mail className="h-4 w-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2
                  id="email-outbox-title"
                  className="font-serif text-xl font-semibold text-[#702003]"
                >
                  Email Outbox
                </h2>
                <span className="rounded-full border border-[#d7cb75]/70 bg-[#f4f0d8] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-[#4d462e]">
                  {logs.length}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#6e6859]">
                Transactional log of simulated candidate correspondence.
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close email outbox"
            onClick={onClose}
            className="rounded-[8px] p-1.5 text-[#5c5648] transition-colors hover:bg-[#f2efe4] hover:text-[#1a1611]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2.5 border-b border-[#e8e4d4] bg-white px-5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8a8372]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search recipient, candidate, subject, or trigger..."
              className="w-full rounded-[8px] border border-[#e8e4d4] bg-[#faf7ec]/70 py-1.5 pl-8 pr-8 text-xs text-[#1a1611] placeholder:text-[#8a8372] focus:border-[#eaba32] focus:bg-white focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear outbox search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#8a8372] hover:text-[#1a1611]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {TRIGGER_CHIPS.map((chip) => {
              const active = triggerCategory === chip.key
              return (
                <button
                  key={chip.key}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTriggerCategory(chip.key)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    active
                      ? 'border-[#702003] bg-[#702003] text-white'
                      : 'border-[#e8e4d4] bg-[#faf7ec] text-[#5c5648] hover:border-[#d7cb75] hover:text-[#1a1611]'
                  }`}
                >
                  {chip.label}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#f0ece0]">
          {isLoading ? (
            <div className="space-y-3 p-5">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="space-y-2 rounded-[12px] border border-[#e8e4d4] p-3.5">
                  <div className="loagma-shimmer h-3.5 w-36 rounded" />
                  <div className="loagma-shimmer h-4 w-3/4 rounded" />
                  <div className="loagma-shimmer h-3 w-1/2 rounded" />
                </div>
              ))}
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center">
              <p className="font-serif text-base font-medium text-[#702003]">
                No correspondence matches
              </p>
              <p className="mt-1 text-xs text-[#6e6859]">
                Try switching trigger filters or clearing your search text.
              </p>
            </div>
          ) : (
            filtered.map((log) => {
              const isOpen = expandedId === log.id
              return (
                <div
                  key={log.id}
                  className="px-5 py-3.5 transition-colors hover:bg-[#faf7ec]/60"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setExpandedId(isOpen ? null : log.id)}
                    className="flex w-full items-start justify-between gap-3 text-left"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full border border-[#17a589]/35 bg-[#e6f7f3] px-2 py-0.5 text-[10px] font-semibold text-[#0d6e5b]">
                          {log.delivery_status}
                        </span>
                        <span className="rounded-full border border-[#d7cb75]/60 bg-[#f4f0d8] px-2 py-0.5 text-[10px] font-medium text-[#4d462e]">
                          {log.trigger_type}
                        </span>
                        <span className="text-[11px] tabular-nums text-[#6e6859]">
                          {formatDateTime(log.created_at)}
                        </span>
                      </div>
                      <div className="mt-1.5 truncate text-xs font-semibold text-[#1a1611]">
                        {log.subject}
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[#5c5648]">
                        To:{' '}
                        {log.applicant_name
                          ? `${log.applicant_name} <${log.recipient_email}>`
                          : log.recipient_email}
                        {log.job_title ? ` · ${log.job_title}` : ''}
                      </div>
                    </div>
                    {isOpen ? (
                      <ChevronDown className="mt-1 h-4 w-4 shrink-0 text-[#702003]" />
                    ) : (
                      <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-[#8a8372]" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="mt-3 space-y-3 rounded-[12px] border border-[#e8e4d4] bg-[#faf7ec] p-3.5">
                      <pre className="whitespace-pre-wrap font-serif text-[13px] leading-relaxed text-[#1a1611]">
                        {log.body_text}
                      </pre>
                      <div className="flex items-center justify-between border-t border-[#e8e4d4] pt-2.5 text-[11px] text-[#6e6859]">
                        <span>Triggered by {log.actor_name}</span>
                        <button
                          type="button"
                          onClick={() => {
                            onOpenApplication(log.application_id)
                            onClose()
                          }}
                          className="inline-flex items-center gap-1 font-semibold text-[#702003] hover:text-[#541702]"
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
