import type { PipelineMetrics } from '../types/ats'

interface PipelineMetricsStripProps {
  metrics: PipelineMetrics
  jobTitle?: string
}

export function PipelineMetricsStrip({ metrics, jobTitle }: PipelineMetricsStripProps) {
  const pills = [
    { label: 'Total', value: metrics.total, tone: 'bg-white border-slate-200 text-slate-900' },
    { label: 'Active', value: metrics.active, tone: 'bg-indigo-50/70 border-indigo-200 text-indigo-900' },
    { label: 'Offer', value: metrics.offer, tone: 'bg-amber-50/70 border-amber-200 text-amber-900' },
    { label: 'Hired', value: metrics.hired, tone: 'bg-emerald-50/70 border-emerald-200 text-emerald-900' },
    { label: 'Rejected', value: metrics.rejected, tone: 'bg-rose-50/70 border-rose-200 text-rose-900' },
  ]

  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h1 className="text-lg font-semibold text-slate-900 tracking-tight">
          {jobTitle ? `${jobTitle} Pipeline` : 'All Candidate Applications'}
        </h1>
        <p className="text-xs text-slate-500">
          {jobTitle
            ? 'Job-scoped stages with atomic transitions, audit history, and simulated outbox.'
            : 'Unified triage across Engineering, B2B Field Sales, and Warehouse Ops.'}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {pills.map((p) => (
          <div
            key={p.label}
            className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs shadow-sm ${p.tone}`}
          >
            <span className="font-medium opacity-75">{p.label}</span>
            <span className="font-semibold tabular-nums">{p.value}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
