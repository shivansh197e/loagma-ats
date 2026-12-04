import { Briefcase, Mail, Send, Users } from 'lucide-react'
import type { Job } from '../types/ats'

interface TopNavbarProps {
  jobs: Job[]
  selectedJobId: string
  onSelectJob: (jobId: string) => void
  activeTab: 'applications' | 'apply'
  onSelectTab: (tab: 'applications' | 'apply') => void
  outboxCount: number
  onOpenOutbox: () => void
}

export function TopNavbar({
  jobs,
  selectedJobId,
  onSelectJob,
  activeTab,
  onSelectTab,
  outboxCount,
  onOpenOutbox,
}: TopNavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={() => onSelectTab('applications')}
            className="flex items-center gap-2.5 text-left"
          >
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white font-bold text-sm shadow-sm">
              L
            </div>
            <div>
              <span className="font-semibold text-slate-900 tracking-tight">Loagma ATS</span>
              <span className="hidden sm:inline-block ml-2 rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">
                Admin
              </span>
            </div>
          </button>

          <div className="h-5 w-px bg-slate-200 hidden sm:block" />

          <nav className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => onSelectTab('applications')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'applications'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              Applications
            </button>
            <button
              type="button"
              onClick={() => onSelectTab('apply')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                activeTab === 'apply'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Send className="h-3.5 w-3.5" />
              Apply Simulator
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-3">
          {activeTab === 'applications' && (
            <div className="flex items-center gap-1.5">
              <Briefcase className="h-3.5 w-3.5 text-slate-400 hidden md:block" />
              <select
                aria-label="Filter by Job"
                value={selectedJobId}
                onChange={(e) => onSelectJob(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                <option value="">All Jobs ({jobs.reduce((acc, j) => acc + j.application_count, 0)})</option>
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} ({j.application_count})
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenOutbox}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-sm hover:bg-slate-50 transition"
          >
            <Mail className="h-3.5 w-3.5 text-indigo-600" />
            <span className="hidden sm:inline">Email Outbox</span>
            <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[11px] font-semibold text-indigo-700">
              {outboxCount}
            </span>
          </button>

          <div
            title="Hardcoded Admin Actor"
            className="hidden lg:flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600"
          >
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            Arnav (Admin)
          </div>
        </div>
      </div>
    </header>
  )
}
