import type { PipelineMetrics } from '../types/ats'

export type MetricFilterKey = 'total' | 'active' | 'offer' | 'hired' | 'rejected'

interface PipelineMetricsStripProps {
  metrics: PipelineMetrics
  jobTitle?: string
  activeMetric?: MetricFilterKey
  onSelectMetric?: (key: MetricFilterKey) => void
}

interface MetricCardDef {
  key: MetricFilterKey
  label: string
  value: number
  caption: string
  accentHex: string
  pillClass: string
  activeCardClass: string
  dotClass: string
}

export function PipelineMetricsStrip({
  metrics,
  jobTitle,
  activeMetric = 'total',
  onSelectMetric,
}: PipelineMetricsStripProps) {
  const total = metrics.total

  const cards: MetricCardDef[] = [
    {
      key: 'total',
      label: 'Total',
      value: metrics.total,
      caption: 'All pipeline records',
      accentHex: '#702003',
      pillClass: 'bg-[#fbeae5] text-[#702003]',
      activeCardClass: 'border-[#702003]/40 ring-2 ring-[#702003]/20 bg-[#fbeae5]/20',
      dotClass: 'bg-[#702003]',
    },
    {
      key: 'active',
      label: 'Active',
      value: metrics.active,
      caption: 'Currently in review',
      accentHex: '#eaba32',
      pillClass: 'bg-[#fdf4d6] text-[#6b4a00]',
      activeCardClass: 'border-[#eaba32] ring-2 ring-[#eaba32]/40 bg-[#fdf4d6]/30',
      dotClass: 'bg-[#eaba32]',
    },
    {
      key: 'offer',
      label: 'Offer',
      value: metrics.offer,
      caption: 'Offer stage candidates',
      accentHex: '#b8860b',
      pillClass: 'bg-[#fdf4d6] text-[#6b4a00]',
      activeCardClass: 'border-[#b8860b]/60 ring-2 ring-[#b8860b]/30 bg-[#fdf4d6]/30',
      dotClass: 'bg-[#b8860b]',
    },
    {
      key: 'hired',
      label: 'Hired',
      value: metrics.hired,
      caption: 'Accepted & onboarded',
      accentHex: '#17a589',
      pillClass: 'bg-[#e6f7f3] text-[#0d6e5b]',
      activeCardClass: 'border-[#17a589]/50 ring-2 ring-[#17a589]/30 bg-[#e6f7f3]/35',
      dotClass: 'bg-[#17a589]',
    },
    {
      key: 'rejected',
      label: 'Rejected',
      value: metrics.rejected,
      caption: 'Closed out of process',
      accentHex: '#c0392b',
      pillClass: 'bg-[#fdecec] text-[#9b2c20]',
      activeCardClass: 'border-[#c0392b]/45 ring-2 ring-[#c0392b]/25 bg-[#fdecec]/30',
      dotClass: 'bg-[#c0392b]',
    },
  ]

  function computeShare(key: MetricFilterKey, value: number): string {
    if (total === 0) return '0%'
    if (key === 'total') return '100%'
    return `${Math.round((value / total) * 100)}%`
  }

  return (
    <section aria-label="Pipeline summary">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h1 className="font-serif text-xl font-semibold tracking-tight text-[#702003] sm:text-2xl">
            {jobTitle ? `${jobTitle} Pipeline` : 'All Candidate Applications'}
          </h1>
          <p className="mt-0.5 text-xs text-[#6e6859]">
            {jobTitle
              ? 'Job-scoped stages with atomic transitions, audit history, and simulated outbox.'
              : 'Unified triage across Engineering, B2B Field Sales, and Warehouse Ops.'}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {cards.map((card) => {
          const isActive = activeMetric === card.key
          const share = computeShare(card.key, card.value)
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => onSelectMetric?.(card.key)}
              aria-pressed={isActive}
              className={`relative overflow-hidden rounded-[14px] border bg-white p-3.5 text-left shadow-loagma-sm transition hover:border-[#d7cb75] ${
                isActive ? card.activeCardClass : 'border-[#e8e4d4] hover:bg-[#faf7ec]/40'
              }`}
            >
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 transition-all"
                style={{
                  height: isActive ? '4px' : '3px',
                  backgroundColor: card.accentHex,
                }}
              />
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5c5648]">
                  <span aria-hidden="true" className={`h-2 w-2 rounded-full ${card.dotClass}`} />
                  {card.label}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${card.pillClass}`}
                >
                  {share}
                </span>
              </div>
              <div className="mt-2 font-serif text-[28px] font-semibold leading-none tabular-nums text-[#1a1611]">
                {card.value}
              </div>
              <p className="mt-2 truncate text-[11px] text-[#6e6859]">{card.caption}</p>
            </button>
          )
        })}
      </div>
    </section>
  )
}
