import {
  AlertTriangle,
  ChevronRight,
  FileText,
  Inbox,
  MessageSquare,
} from 'lucide-react'
import type { ApplicationSummary } from '../types/ats'
import {
  formatRelativeTime,
  getAvatarClasses,
  getInitials,
  stageBadgeClasses,
  stageDotColor,
} from '../utils/format'

interface ApplicationsTableViewProps {
  items: ApplicationSummary[]
  isLoading: boolean
  onSelectApplication: (appId: string) => void
  selectedAppId?: string
  onClearFilters?: () => void
}

export function ApplicationsTableView({
  items,
  isLoading,
  onSelectApplication,
  selectedAppId,
  onClearFilters,
}: ApplicationsTableViewProps) {
  if (isLoading) {
    return (
      <div className="overflow-hidden rounded-[14px] border border-[#e8e4d4] bg-white shadow-loagma-sm">
        <div className="border-b border-[#e8e4d4] bg-[#faf7ec] px-4 py-3">
          <div className="loagma-shimmer h-3.5 w-48 rounded" />
        </div>
        <div className="divide-y divide-[#f0ece0]">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex h-16 items-center justify-between gap-4 px-4">
              <div className="flex items-center gap-3">
                <div className="loagma-shimmer h-9 w-9 shrink-0 rounded-full" />
                <div className="space-y-1.5">
                  <div className="loagma-shimmer h-3.5 w-36 rounded" />
                  <div className="loagma-shimmer h-2.5 w-48 rounded" />
                </div>
              </div>
              <div className="hidden h-5 w-28 rounded-md sm:block loagma-shimmer" />
              <div className="loagma-shimmer h-5 w-24 rounded-full" />
              <div className="hidden h-4 w-20 rounded md:block loagma-shimmer" />
            </div>
          ))}
        </div>
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className="rounded-[14px] border border-[#e8e4d4] bg-white p-12 text-center shadow-loagma-sm">
        <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-[#e8e4d4] bg-[#faf7ec] text-[#702003]">
          <Inbox className="h-5 w-5" />
        </div>
        <h2 className="mt-3 font-serif text-lg font-semibold text-[#702003]">
          No applications match your filters
        </h2>
        <p className="mt-1 text-xs text-[#6e6859]">
          Try clearing search text, switching jobs, or adjusting tag and status filters.
        </p>
        {onClearFilters && (
          <button
            type="button"
            onClick={onClearFilters}
            className="mt-4 inline-flex items-center rounded-[8px] bg-[#702003] px-4 py-2 text-xs font-semibold text-white shadow-loagma-sm transition hover:bg-[#541702]"
          >
            Clear all filters
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-[14px] border border-[#e8e4d4] bg-white shadow-loagma-sm">
      <div className="loagma-scrollbar overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="sticky top-0 z-10 border-b border-[#e8e4d4] bg-[#faf7ec] text-[11px] font-semibold uppercase tracking-wider text-[#5c5648]">
              <th className="px-4 py-3">Candidate</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Stage</th>
              <th className="px-4 py-3">Tags</th>
              <th className="px-4 py-3 text-right">Notes</th>
              <th className="px-4 py-3 text-right">Applied</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#f0ece0] text-xs">
            {items.map((app) => {
              const isSelected = selectedAppId === app.id
              const visibleTags = app.tags.slice(0, 2)
              const overflowCount = app.tags.length - visibleTags.length
              return (
                <tr
                  key={app.id}
                  tabIndex={0}
                  aria-selected={isSelected}
                  onClick={() => onSelectApplication(app.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault()
                      onSelectApplication(app.id)
                    }
                  }}
                  className={`group h-16 cursor-pointer transition ${
                    isSelected ? 'bg-[#fbeae5]/45' : 'hover:bg-[#faf7ec]/70'
                  }`}
                >
                  {/* Candidate */}
                  <td
                    className={`px-4 py-2.5 transition ${
                      isSelected
                        ? 'shadow-[inset_3px_0_0_#702003]'
                        : 'group-hover:shadow-[inset_3px_0_0_#eaba32]'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div
                        aria-hidden="true"
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-semibold ${getAvatarClasses(
                          app.applicant_name || app.id
                        )}`}
                      >
                        {getInitials(app.applicant_name)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate font-semibold text-[#1a1611] group-hover:text-[#702003]">
                            {app.applicant_name}
                          </span>
                          {app.has_cover_letter && (
                            <span
                              title="Includes cover letter"
                              className="inline-flex items-center text-[#702003]"
                            >
                              <FileText className="h-3.5 w-3.5" />
                            </span>
                          )}
                          {app.is_stale && (
                            <span
                              title={`In stage for ${app.days_in_stage} days`}
                              className="inline-flex items-center gap-1 rounded-full border border-[#b45309]/35 bg-[#fef3c7] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[#92400e]"
                            >
                              <AlertTriangle className="h-2.5 w-2.5" />
                              Stale · {app.days_in_stage}d
                            </span>
                          )}
                          {app.archived_at && (
                            <span className="rounded-full border border-[#e8e4d4] bg-[#f2efe4] px-2 py-0.5 text-[10px] font-medium text-[#5c5648]">
                              Archived
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 truncate text-[11px] tabular-nums text-[#6e6859]">
                          {app.applicant_email} · {app.applicant_phone}
                        </div>
                      </div>
                    </div>
                  </td>

                  {/* Role */}
                  <td className="px-4 py-2.5">
                    <span className="inline-flex items-center rounded-[6px] border border-[#e8e4d4] bg-[#faf7ec] px-2 py-0.5 text-[11px] font-medium text-[#1a1611]">
                      {app.job_title}
                    </span>
                    <div className="mt-0.5 text-[11px] text-[#6e6859]">{app.job_department}</div>
                  </td>

                  {/* Stage */}
                  <td className="px-4 py-2.5 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${stageBadgeClasses(
                        app.current_stage_type,
                        app.current_stage_slug
                      )}`}
                    >
                      <span
                        aria-hidden="true"
                        className="h-1.5 w-1.5 rounded-full"
                        style={{
                          backgroundColor: stageDotColor(
                            app.current_stage_type,
                            app.current_stage_slug
                          ),
                        }}
                      />
                      {app.current_stage_name}
                    </span>
                  </td>

                  {/* Tags (up to 2 + +N) */}
                  <td className="px-4 py-2.5">
                    <div className="flex max-w-[230px] flex-wrap items-center gap-1">
                      {visibleTags.map((t) => (
                        <span
                          key={t.id}
                          className="inline-flex items-center gap-1 rounded-full border border-[#e8e4d4] bg-[#faf7ec] px-2 py-0.5 text-[10px] font-medium text-[#1a1611]"
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: t.color_hex }}
                          />
                          {t.name}
                        </span>
                      ))}
                      {overflowCount > 0 && (
                        <span className="rounded-full border border-[#e8e4d4] bg-[#f2efe4] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-[#5c5648]">
                          +{overflowCount}
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Notes (right-aligned tabular-nums) */}
                  <td className="px-4 py-2.5 text-right tabular-nums">
                    {app.note_count > 0 ? (
                      <span className="inline-flex items-center justify-end gap-1 text-[11px] font-medium text-[#5c5648]">
                        <MessageSquare className="h-3 w-3 text-[#6e6859]" />
                        {app.note_count}
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#6e6859]">&mdash;</span>
                    )}
                  </td>

                  {/* Applied (right-aligned tabular-nums + hover chevron) */}
                  <td className="px-4 py-2.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center justify-end gap-2">
                      <div className="tabular-nums">
                        <div className="text-[11px] font-medium text-[#5c5648]">
                          {formatRelativeTime(app.applied_at)}
                        </div>
                        <div className="text-[10px] text-[#6e6859]">
                          moved {formatRelativeTime(app.stage_entered_at)}
                        </div>
                      </div>
                      <ChevronRight
                        aria-hidden="true"
                        className="h-4 w-4 text-[#8a8372] opacity-0 transition group-hover:translate-x-0.5 group-hover:text-[#702003] group-hover:opacity-100"
                      />
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
