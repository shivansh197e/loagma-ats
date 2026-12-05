import { Briefcase, ChevronDown, Mail, Send, Users } from 'lucide-react'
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
  const totalApplications = jobs.reduce((acc, j) => acc + j.application_count, 0)
  const selectedJob = selectedJobId ? jobs.find((j) => j.id === selectedJobId) : undefined
  const activeCount = selectedJob ? selectedJob.application_count : totalApplications

  return (
    <header className="sticky top-0 z-30 border-b border-[#e8e4d4] bg-white/95 backdrop-blur-md">
      <div
        aria-hidden="true"
        className="h-[3px] w-full bg-gradient-to-r from-[#702003] via-[#eaba32] to-[#d7cb75]"
      />
      <div className="mx-auto flex h-16 max-w-[1440px] items-center justify-between gap-2 px-3 sm:px-5 lg:gap-3 lg:px-6">
        {/* Left: Loagma Monogram, Wordmark & Job Switcher */}
        <div className="flex min-w-0 items-center gap-2 lg:gap-3">
          <button
            type="button"
            onClick={() => onSelectTab('applications')}
            className="flex shrink-0 items-center gap-2.5 rounded-[10px] text-left transition hover:opacity-90"
          >
            <svg
              viewBox="0 0 36 36"
              aria-hidden="true"
              className="h-9 w-9 shrink-0 rounded-[10px] shadow-loagma-sm"
            >
              <defs>
                <linearGradient id="loagma-monogram-grad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#702003" />
                  <stop offset="100%" stopColor="#4e1501" />
                </linearGradient>
              </defs>
              <rect width="36" height="36" rx="10" fill="url(#loagma-monogram-grad)" />
              <rect
                x="1"
                y="1"
                width="34"
                height="34"
                rx="9"
                fill="none"
                stroke="#eaba32"
                strokeOpacity="0.65"
                strokeWidth="1.25"
              />
              <path d="M28 5.5L30.5 8L28 10.5L25.5 8Z" fill="#eaba32" />
              <path
                d="M12.5 10.5V25.5H23.5"
                fill="none"
                stroke="#fafaf7"
                strokeWidth="3.1"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
            <div className="leading-tight">
              <div className="font-serif text-[17px] font-semibold leading-none tracking-wide text-[#702003]">
                LOAGMA
              </div>
              <div className="mt-1 hidden text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6e6859] sm:block">
                HIRING ADMIN
              </div>
            </div>
          </button>

          {activeTab === 'applications' && (
            <>
              <div className="hidden h-6 w-px shrink-0 bg-[#e8e4d4] sm:block" />
              <div className="relative flex min-w-0 max-w-full items-center gap-1.5 overflow-hidden rounded-full border border-[#e8e4d4] bg-[#faf7ec] py-1 pl-3 pr-2 shadow-loagma-sm transition hover:border-[#d7cb75]">
                <span
                  aria-hidden="true"
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    selectedJobId ? 'bg-[#17a589]' : 'bg-[#eaba32]'
                  }`}
                />
                <Briefcase className="hidden h-3.5 w-3.5 shrink-0 text-[#6e6859] lg:block" />
                <select
                  aria-label="Filter by Job"
                  value={selectedJobId}
                  onChange={(e) => onSelectJob(e.target.value)}
                  className="min-w-0 w-[104px] cursor-pointer appearance-none truncate bg-transparent pr-5 text-xs font-medium text-[#1a1611] focus:outline-none sm:w-[116px] md:w-[136px] lg:w-auto lg:max-w-[220px]"
                >
                  <option value="">All Jobs ({totalApplications})</option>
                  {jobs.map((j) => (
                    <option key={j.id} value={j.id}>
                      {j.title} ({j.application_count})
                    </option>
                  ))}
                </select>
                <ChevronDown
                  aria-hidden="true"
                  className="pointer-events-none -ml-4 h-3.5 w-3.5 shrink-0 text-[#6e6859]"
                />
                <span className="shrink-0 rounded-full border border-[#e8e4d4] bg-white px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#5c5648]">
                  {activeCount}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Center: Segmented Navigation */}
        <nav
          aria-label="Workspace sections"
          className="inline-flex shrink-0 items-center gap-1 rounded-[10px] border border-[#e8e4d4] bg-[#f2efe4] p-1"
        >
          <button
            type="button"
            onClick={() => onSelectTab('applications')}
            aria-current={activeTab === 'applications' ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1.5 text-xs font-medium transition sm:px-3 ${
              activeTab === 'applications'
                ? 'bg-white text-[#702003] shadow-loagma-sm'
                : 'text-[#5c5648] hover:text-[#1a1611]'
            }`}
          >
            <Users className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Applications</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('apply')}
            aria-current={activeTab === 'apply' ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1.5 text-xs font-medium transition sm:px-3 ${
              activeTab === 'apply'
                ? 'bg-white text-[#702003] shadow-loagma-sm'
                : 'text-[#5c5648] hover:text-[#1a1611]'
            }`}
          >
            <Send className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Apply Simulator</span>
          </button>
        </nav>

        {/* Right: Outbox Trigger & Actor Chip */}
        <div className="flex shrink-0 items-center gap-2.5">
          <button
            type="button"
            onClick={onOpenOutbox}
            className="inline-flex items-center gap-2 rounded-[8px] border border-[#e8e4d4] bg-white px-3 py-1.5 text-xs font-medium text-[#1a1611] shadow-loagma-sm transition hover:border-[#d7cb75] hover:bg-[#faf7ec]"
          >
            <Mail className="h-3.5 w-3.5 text-[#702003]" />
            <span className="hidden sm:inline">Outbox</span>
            <span className="rounded-full bg-[#702003] px-1.5 py-0.5 text-[11px] font-semibold tabular-nums text-white">
              {outboxCount}
            </span>
          </button>

          <div
            title="Hardcoded Admin Actor"
            className="hidden items-center gap-2 rounded-full border border-[#e8e4d4] bg-[#faf7ec] px-2.5 py-1 text-xs font-medium text-[#5c5648] lg:flex"
          >
            <span className="h-2 w-2 rounded-full bg-[#17a589]" />
            Arnav (Admin)
          </div>
        </div>
      </div>
    </header>
  )
}
