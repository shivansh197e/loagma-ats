import { AlertTriangle, FileText, MessageSquare } from 'lucide-react'
import type { ApplicationSummary } from '../types/ats'
import { formatRelativeTime, stageBadgeClasses } from '../utils/format'

interface ApplicationsTableViewProps {
  items: ApplicationSummary[]
  isLoading: boolean
  onSelectApplication: (appId: string) => void
}

export function ApplicationsTableView({
  items,
  isLoading,
  onSelectApplication,
}: ApplicationsTableViewProps) {
  if (isLoading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
        Loading candidate applications...
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
        <p className="text-sm font-medium text-slate-800">No applications match your filters</p>
        <p className="mt-1 text-xs text-slate-500">
          Try clearing search text, switching jobs, or adjusting tag filters.
        </p>
      </div>
    )
  }

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="px-4 py-3">Candidate</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">Stage</th>
              <th className="px-4 py-3">Tags</th>
              <th className="px-4 py-3">Signals</th>
              <th className="px-4 py-3 text-right">Applied</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {items.map((app) => (
              <tr
                key={app.id}
                onClick={() => onSelectApplication(app.id)}
                className="cursor-pointer transition hover:bg-indigo-50/35"
              >
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-slate-900">
                      {app.applicant_name}
                    </span>
                    {app.is_stale && (
                      <span
                        title={`In stage for ${app.days_in_stage} days`}
                        className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700 border border-amber-200"
                      >
                        <AlertTriangle className="h-2.5 w-2.5" />
                        {app.days_in_stage}d
                      </span>
                    )}
                    {app.archived_at && (
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                        Archived
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-500">
                    {app.applicant_email} · {app.applicant_phone}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="font-medium text-slate-800">{app.job_title}</div>
                  <div className="text-[11px] text-slate-400">{app.job_department}</div>
                </td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${stageBadgeClasses(
                      app.current_stage_type,
                      app.current_stage_slug
                    )}`}
                  >
                    {app.current_stage_name}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap gap-1 max-w-[260px]">
                    {app.tags.slice(0, 3).map((t) => (
                      <span
                        key={t.id}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-medium text-slate-700"
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: t.color_hex }}
                        />
                        {t.name}
                      </span>
                    ))}
                    {app.tags.length > 3 && (
                      <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] text-slate-500">
                        +{app.tags.length - 3}
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2.5 text-slate-500">
                    {app.note_count > 0 && (
                      <span className="inline-flex items-center gap-1 text-[11px]">
                        <MessageSquare className="h-3 w-3 text-slate-400" />
                        {app.note_count}
                      </span>
                    )}
                    {app.has_cover_letter && (
                      <span
                        title="Includes cover letter"
                        className="inline-flex items-center gap-1 text-[11px] text-indigo-600"
                      >
                        <FileText className="h-3 w-3" />
                        CL
                      </span>
                    )}
                  </div>
                </td>
                <td className="px-4 py-3 text-right text-[11px] text-slate-500 whitespace-nowrap">
                  <div>{formatRelativeTime(app.applied_at)}</div>
                  <div className="text-[10px] text-slate-400">
                    moved {formatRelativeTime(app.stage_entered_at)}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
