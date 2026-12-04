import { useMemo, useState } from 'react'
import { AlertTriangle, MessageSquare, FileText, ArrowRight } from 'lucide-react'
import type { ApplicationSummary, PipelineStage } from '../types/ats'
import { formatRelativeTime, stageBadgeClasses } from '../utils/format'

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
      map.set(s.id, stages.filter((other) => other.id !== s.id))
    }
    return map
  }, [stages])

  if (isLoading) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-12 text-center text-xs text-slate-500">
        Loading pipeline board...
      </div>
    )
  }

  return (
    <div className="flex gap-3.5 overflow-x-auto pb-4">
      {stages.map((stage) => {
        const cards = cardsByStage.get(stage.id) ?? []
        const otherStages = otherStagesByStageId.get(stage.id) ?? []
        const isDropTarget = hoverStageId === stage.id && draggedAppId !== null
        return (
          <div
            key={stage.id}
            onDragOver={(e) => {
              e.preventDefault()
              if (hoverStageId !== stage.id) setHoverStageId(stage.id)
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                setHoverStageId(null)
              }
            }}
            onDrop={(e) => {
              e.preventDefault()
              setHoverStageId(null)
              const appId = e.dataTransfer.getData('text/plain') || draggedAppId
              setDraggedAppId(null)
              if (!appId) return
              const app = appById.get(appId)
              if (app && app.current_stage_id !== stage.id) {
                onRequestStageMove(app, stage)
              }
            }}
            className={`flex w-[285px] shrink-0 flex-col rounded-xl border transition ${
              isDropTarget
                ? 'border-indigo-400 bg-indigo-50/40 ring-2 ring-indigo-400/20'
                : 'border-slate-200 bg-slate-100/70'
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-200/80 px-3.5 py-2.5">
              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${stageBadgeClasses(
                    stage.stage_type,
                    stage.slug
                  )}`}
                >
                  {stage.name}
                </span>
              </div>
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 shadow-sm">
                {cards.length}
              </span>
            </div>

            <div className="flex-1 space-y-2.5 p-2.5 min-h-[260px]">
              {cards.length === 0 && (
                <div className="rounded-lg border border-dashed border-slate-200 py-8 text-center text-[11px] text-slate-400">
                  Drop candidate here
                </div>
              )}
              {cards.map((app) => (
                <div
                  key={app.id}
                  draggable
                  onDragStart={(e) => {
                    setDraggedAppId(app.id)
                    e.dataTransfer.setData('text/plain', app.id)
                    e.dataTransfer.effectAllowed = 'move'
                  }}
                  onDragEnd={() => {
                    setDraggedAppId(null)
                    setHoverStageId(null)
                  }}
                  onClick={() => onSelectApplication(app.id)}
                  className="group cursor-pointer rounded-xl border border-slate-200 bg-white p-3 shadow-sm transition hover:border-indigo-300 hover:shadow-md"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-slate-900 group-hover:text-indigo-700">
                        {app.applicant_name}
                      </div>
                      <div className="truncate text-[11px] text-slate-500">
                        {app.applicant_email}
                      </div>
                    </div>
                    {app.is_stale && (
                      <span
                        title={`In stage for ${app.days_in_stage} days`}
                        className="inline-flex shrink-0 items-center gap-0.5 rounded-full border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700"
                      >
                        <AlertTriangle className="h-2.5 w-2.5" />
                        {app.days_in_stage}d
                      </span>
                    )}
                  </div>

                  {app.tags.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {app.tags.slice(0, 3).map((t) => (
                        <span
                          key={t.id}
                          className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[10px] font-medium text-slate-600"
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: t.color_hex }}
                          />
                          {t.name}
                        </span>
                      ))}
                    </div>
                  )}

                  <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-400">
                    <div className="flex items-center gap-2">
                      <span>{formatRelativeTime(app.applied_at)}</span>
                      {app.note_count > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-slate-500">
                          <MessageSquare className="h-3 w-3" />
                          {app.note_count}
                        </span>
                      )}
                      {app.has_cover_letter && (
                        <FileText className="h-3 w-3 text-indigo-500" />
                      )}
                    </div>

                    <div onClick={(e) => e.stopPropagation()}>
                      <select
                        aria-label={`Move ${app.applicant_name} stage`}
                        value=""
                        onChange={(e) => {
                          const target = stages.find((s) => s.id === e.target.value)
                          if (target) onRequestStageMove(app, target)
                        }}
                        className="rounded border border-slate-200 bg-slate-50 px-1 py-0.5 text-[10px] font-medium text-slate-600 hover:border-indigo-300"
                      >
                        <option value="" disabled>
                          Move →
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
              ))}
            </div>
            {stage.auto_email_template && (
              <div className="flex items-center gap-1 border-t border-slate-200/70 px-3 py-1.5 text-[10px] text-slate-400">
                <ArrowRight className="h-2.5 w-2.5 text-indigo-400" />
                Auto-logs simulated email
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
