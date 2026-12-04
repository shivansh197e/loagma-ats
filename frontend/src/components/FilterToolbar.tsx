import { useEffect, useMemo, useRef, useState } from 'react'
import { Columns3, List, Search, Tag as TagIcon, X } from 'lucide-react'
import type { PipelineStage, Tag } from '../types/ats'

interface FilterToolbarProps {
  searchInput: string
  onSearchChange: (val: string) => void
  view: 'table' | 'kanban'
  onViewChange: (view: 'table' | 'kanban') => void
  stages: PipelineStage[]
  selectedStageId: string
  onStageChange: (stageId: string) => void
  allTags: Tag[]
  selectedTagIds: string[]
  tagMode: 'AND' | 'OR'
  onToggleTag: (tagId: string) => void
  onTagModeChange: (mode: 'AND' | 'OR') => void
  sort: string
  onSortChange: (sort: string) => void
  includeArchived: boolean
  onIncludeArchivedChange: (val: boolean) => void
  onClearAll: () => void
}

export function FilterToolbar({
  searchInput,
  onSearchChange,
  view,
  onViewChange,
  stages,
  selectedStageId,
  onStageChange,
  allTags,
  selectedTagIds,
  tagMode,
  onToggleTag,
  onTagModeChange,
  sort,
  onSortChange,
  includeArchived,
  onIncludeArchivedChange,
  onClearAll,
}: FilterToolbarProps) {
  const [tagMenuOpen, setTagMenuOpen] = useState(false)
  const popRef = useRef<HTMLDivElement>(null)

  const selectedTagSet = useMemo(() => new Set(selectedTagIds), [selectedTagIds])
  const tagById = useMemo(() => {
    const map = new Map<string, Tag>()
    for (const t of allTags) map.set(t.id, t)
    return map
  }, [allTags])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setTagMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const hasFilters =
    Boolean(searchInput) ||
    Boolean(selectedStageId) ||
    selectedTagIds.length > 0 ||
    includeArchived

  return (
    <div className="flex flex-col gap-2.5 rounded-xl border border-slate-200 bg-white p-3 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-1 flex-wrap items-center gap-2 min-w-[240px]">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search name, email, phone, resume text..."
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 py-1.5 pl-8 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {stages.length > 0 && (
            <select
              aria-label="Filter by stage"
              value={selectedStageId}
              onChange={(e) => onStageChange(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">All Stages</option>
              {stages.map((st) => (
                <option key={st.id} value={st.id}>
                  {st.name}
                </option>
              ))}
            </select>
          )}

          <div className="relative" ref={popRef}>
            <button
              type="button"
              onClick={() => setTagMenuOpen((o) => !o)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                selectedTagIds.length > 0
                  ? 'border-indigo-300 bg-indigo-50 text-indigo-700'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <TagIcon className="h-3.5 w-3.5" />
              Tags
              {selectedTagIds.length > 0 && (
                <span className="rounded-full bg-indigo-600 px-1.5 py-0.2 text-[10px] text-white">
                  {selectedTagIds.length} ({tagMode})
                </span>
              )}
            </button>

            {tagMenuOpen && (
              <div className="absolute left-0 top-full z-20 mt-1.5 w-64 rounded-xl border border-slate-200 bg-white p-2.5 shadow-xl">
                <div className="mb-2 flex items-center justify-between border-b border-slate-100 pb-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Filter by Tags
                  </span>
                  <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px]">
                    {(['OR', 'AND'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onTagModeChange(m)}
                        className={`rounded px-1.5 py-0.5 font-medium ${
                          tagMode === m
                            ? 'bg-white text-indigo-700 shadow-sm'
                            : 'text-slate-500'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1">
                  {allTags.map((t) => {
                    const checked = selectedTagSet.has(t.id)
                    return (
                      <label
                        key={t.id}
                        className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1.5 text-xs hover:bg-slate-50"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => onToggleTag(t.id)}
                            className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                          />
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: t.color_hex }}
                          />
                          <span className="font-medium text-slate-700">{t.name}</span>
                        </span>
                        <span className="text-[11px] text-slate-400">{t.usage_count ?? 0}</span>
                      </label>
                    )
                  })}
                </div>
              </div>
            )}
          </div>

          <select
            aria-label="Sort applications"
            value={sort}
            onChange={(e) => onSortChange(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            <option value="applied_at">Newest Applied</option>
            <option value="updated_at">Recently Moved</option>
            <option value="stage_position">Pipeline Stage</option>
          </select>

          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-slate-600 pl-1">
            <input
              type="checkbox"
              checked={includeArchived}
              onChange={(e) => onIncludeArchivedChange(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            Archived
          </label>

          {hasFilters && (
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-800 px-1.5"
            >
              Reset
            </button>
          )}
        </div>

        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => onViewChange('table')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              view === 'table'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Table
          </button>
          <button
            type="button"
            onClick={() => onViewChange('kanban')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
              view === 'kanban'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Columns3 className="h-3.5 w-3.5" />
            Kanban
          </button>
        </div>
      </div>

      {selectedTagIds.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2">
          <span className="text-[11px] font-medium text-slate-500">
            Active tags ({tagMode}):
          </span>
          {selectedTagIds.map((tid) => {
            const tag = tagById.get(tid)
            if (!tag) return null
            return (
              <button
                key={tid}
                type="button"
                onClick={() => onToggleTag(tid)}
                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: tag.color_hex }}
                />
                {tag.name}
                <X className="h-3 w-3 text-slate-400" />
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
