import { useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  FileText,
  GripVertical,
  MessageSquare,
} from 'lucide-react'
import type { ApplicationSummary, PipelineStage } from '../types/ats'
import { formatRelativeTime, stageDotColor } from '../utils/format'

interface KanbanBoardViewProps {
  stages: PipelineStage[]
  items: ApplicationSummary[]
  isLoading: boolean
  onSelectApplication: (appId: string) => void
  onRequestStageMove: (app: ApplicationSummary, targetStage: PipelineStage) => void
}

export function KanbanBoardView({
  stages,
  items,
  isLoading,
  onSelectApplication,
  onRequestStageMove,
}: KanbanBoardViewProps) {
  const [draggedAppId, setDraggedAppId] = useState<string | null>(null)
  const [hoverStageId, setHoverStageId] = useState<string | null>(null)
  const dragDepthRef = useRef<Record<string, number>>({})

  const cardsByStage = useMemo(() => {
    const map = new Map<string, ApplicationSummary[]>()
    for (const s of stages) map.set(s.id, [])
    for (const item of items) {
      const list = map.get(item.current_stage_id)
      if (list) list.push(item)
    }
    return map
  }, [stages, items])

  const appById = useMemo(() => {
    const map = new Map<string, ApplicationSummary>()
    for (const item of items) map.set(item.id, item)
    return map
  }, [items])

  const otherStagesByStageId = useMemo(() => {
    const map = new Map<string, PipelineStage[]>()
    for (const s of stages) {
      map.set(
        s.id,
        stages.filter((other) => other.id !== s.id)
      )
    }
    return map
  }, [stages])

  if (isLoading) {
    return (
      <div className="loagma-scrollbar flex gap-3.5 overflow-x-auto pb-4">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div
            key={idx}
            className="flex w-[312px] shrink-0 flex-col rounded-[14px] border border-[#e8e4d4] bg-[#faf7ec] p-3"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="loagma-shimmer h-4 w-28 rounded" />
              <div className="loagma-shimmer h-5 w-7 rounded-full" />
            </div>
            <div className="space-y-2.5">
              <div className="loagma-shimmer h-28 rounded-[12px]" />
              <div className="loagma-shimmer h-28 rounded-[12px]" />
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="loagma-scrollbar flex gap-3.5 overflow-x-auto pb-4">
      {stages.map((stage) => {
        const cards = cardsByStage.get(stage.id) ?? []
        const otherStages = otherStagesByStageId.get(stage.id) ?? []
        const canDropHere =
          draggedAppId !== null && appById.get(draggedAppId)?.current_stage_id !== stage.id
        const isDropTarget = hoverStageId === stage.id && canDropHere

        return (
          <div
            key={stage.id}
            onDragEnter={(e) => {
              e.preventDefault()
              if (!canDropHere) return
              dragDepthRef.current[stage.id] = (dragDepthRef.current[stage.id] ?? 0) + 1
              if (hoverStageId !== stage.id) setHoverStageId(stage.id)
            }}
            onDragOver={(e) => {
              e.preventDefault()
              if (!canDropHere) {
                e.dataTransfer.dropEffect = 'none'
                return
              }
              e.dataTransfer.dropEffect = 'move'
              if (hoverStageId !== stage.id) setHoverStageId(stage.id)
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                dragDepthRef.current[stage.id] = 0
                if (hoverStageId === stage.id) setHoverStageId(null)
              } else {
                const next = Math.max(0, (dragDepthRef.current[stage.id] ?? 1) - 1)
                dragDepthRef.current[stage.id] = next
                if (next === 0 && hoverStageId === stage.id) setHoverStageId(null)
              }
            }}
            onDrop={(e) => {
              e.preventDefault()
              dragDepthRef.current[stage.id] = 0
              setHoverStageId(null)
              const appId = e.dataTransfer.getData('text/plain') || draggedAppId
              setDraggedAppId(null)
              if (!appId) return
              const app = appById.get(appId)
              if (app && app.current_stage_id !== stage.id) {
                onRequestStageMove(app, stage)
              }
            }}
            className={`flex w-[312px] shrink-0 flex-col rounded-[14px] border transition ${
              isDropTarget
                ? 'border-[#eaba32] bg-[#fdf4d6]/55 ring-2 ring-[#eaba32]/40'
                : 'border-[#e8e4d4] bg-[#faf7ec]'
            }`}
          >
            {/* Sticky column header */}
            <div className="sticky top-0 z-10 flex items-center justify-between gap-2 rounded-t-[14px] border-b border-[#e8e4d4] bg-[#faf7ec]/95 px-3.5 py-2.5 backdrop-blur-sm">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{
                    backgroundColor: stageDotColor(stage.stage_type, stage.slug),
                  }}
                />
                <span className="truncate text-xs font-semibold text-[#1a1611]">
                  {stage.name}
                </span>
                {stage.is_terminal && (
                  <span className="shrink-0 rounded-full border border-[#d7cb75] bg-[#f4f0d8] px-1.5 py-0.5 text-[10px] font-medium text-[#4d462e]">
                    Terminal
                  </span>
                )}
              </div>
              <span className="shrink-0 rounded-full border border-[#e8e4d4] bg-white px-2 py-0.5 text-[11px] font-semibold tabular-nums text-[#5c5648] shadow-sm">
                {cards.length}
              </span>
            </div>

            <div className="flex-1 space-y-2.5 p-2.5 min-h-[260px]">
              {isDropTarget && (
                <div className="rounded-[10px] border border-dashed border-[#eaba32] bg-[#fdf4d6] px-3 py-2 text-center text-[11px] font-semibold text-[#6b4a00]">
                  Drop to move to {stage.name}
                </div>
              )}

              {cards.length === 0 && !isDropTarget && (
                <div className="rounded-[10px] border border-dashed border-[#d7cb75] bg-white/60 py-8 text-center text-[11px] text-[#6e6859]">
                  Drop candidate here
                </div>
              )}

              {cards.map((app) => {
                const visibleTags = app.tags.slice(0, 3)
                const overflowCount = app.tags.length - visibleTags.length
                const isDragging = draggedAppId === app.id

                return (
                  <div
                    key={app.id}
                    draggable
                    onDragStart={(e) => {
                      dragDepthRef.current = {}
                      setDraggedAppId(app.id)
                      e.dataTransfer.setData('text/plain', app.id)
                      e.dataTransfer.effectAllowed = 'move'
                    }}
                    onDragEnd={() => {
                      dragDepthRef.current = {}
                      setDraggedAppId(null)
                      setHoverStageId(null)
                    }}
                    onClick={() => onSelectApplication(app.id)}
                    className={`group cursor-pointer rounded-[12px] border border-[#e8e4d4] bg-white p-3 shadow-loagma-sm transition hover:border-[#d7cb75] hover:shadow-loagma-md ${
                      isDragging ? 'opacity-50' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-1.5">
                        <GripVertical
                          aria-hidden="true"
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#8a8372] transition group-hover:text-[#5c5648]"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold text-[#1a1611] group-hover:text-[#702003]">
                            {app.applicant_name}
                          </div>
                          <div className="truncate text-[11px] text-[#6e6859]">
                            {app.applicant_email}
                          </div>
                        </div>
                      </div>
                      {app.is_stale && (
                        <span
                          title={`In stage for ${app.days_in_stage} days`}
                          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[#b45309]/35 bg-[#fef3c7] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-[#92400e]"
                        >
                          <AlertTriangle className="h-2.5 w-2.5" />
                          Stale · {app.days_in_stage}d
                        </span>
                      )}
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2 pl-5">
                      <span className="truncate text-[11px] font-medium text-[#5c5648]">
                        {app.job_title}
                      </span>
                      {app.has_cover_letter && (
                        <span
                          title="Includes cover letter"
                          className="inline-flex shrink-0 items-center text-[#702003]"
                        >
                          <FileText className="h-3 w-3" />
                        </span>
                      )}
                    </div>

                    {app.tags.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1 pl-5">
                        {visibleTags.map((t) => (
                          <span
                            key={t.id}
                            className="inline-flex items-center gap-1 rounded-full border border-[#e8e4d4] bg-[#faf7ec] px-1.5 py-0.5 text-[10px] font-medium text-[#1a1611]"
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
                    )}

                    <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#f0ece0] pt-2 text-[11px] text-[#6e6859]">
                      <div className="flex items-center gap-2.5 tabular-nums">
                        <span>{formatRelativeTime(app.applied_at)}</span>
                        {app.note_count > 0 && (
                          <span className="inline-flex items-center gap-1 font-medium text-[#5c5648]">
                            <MessageSquare className="h-3 w-3 text-[#6e6859]" />
                            {app.note_count}
                          </span>
                        )}
                      </div>

                      <div
                        onClick={(e) => e.stopPropagation()}
                        onMouseDown={(e) => e.stopPropagation()}
                        onDragStart={(e) => e.stopPropagation()}
                      >
                        <select
                          aria-label={`Move ${app.applicant_name} stage`}
                          value=""
                          onChange={(e) => {
                            const target = stages.find((s) => s.id === e.target.value)
                            if (target) onRequestStageMove(app, target)
                          }}
                          className="cursor-pointer rounded-[6px] border border-[#e8e4d4] bg-[#faf7ec] px-1.5 py-0.5 text-[10px] font-medium text-[#5c5648] transition hover:border-[#d7cb75] hover:text-[#1a1611]"
                        >
                          <option value="" disabled>
                            Move &rarr;
                          </option>
                          {otherStages.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            {stage.auto_email_template && (
              <div className="flex items-center gap-1.5 border-t border-[#e8e4d4] px-3.5 py-2 text-[10px] font-medium text-[#6e6859]">
                <ArrowRight className="h-3 w-3 shrink-0 text-[#702003]" />
                Auto-logs simulated email
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
