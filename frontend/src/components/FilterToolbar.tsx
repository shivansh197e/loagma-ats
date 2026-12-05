import { useEffect, useMemo, useRef, useState } from 'react'
import { Archive, ChevronDown, Columns3, List, Search, Tag as TagIcon, X } from 'lucide-react'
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
  activeMetric?: string
  onClearMetric?: () => void
  onClearTags?: () => void
  searchShortcutDisabled?: boolean
}

const METRIC_LABELS: Record<string, string> = {
  active: 'Active',
  offer: 'Offer',
  hired: 'Hired',
  rejected: 'Rejected',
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
  activeMetric,
  onClearMetric,
  onClearTags,
  searchShortcutDisabled = false,
}: FilterToolbarProps) {
  const [tagMenuOpen, setTagMenuOpen] = useState(false)
  const [tagSearch, setTagSearch] = useState('')
  const popRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const selectedTagSet = useMemo(() => new Set(selectedTagIds), [selectedTagIds])
  const tagById = useMemo(() => {
    const map = new Map<string, Tag>()
    for (const t of allTags) map.set(t.id, t)
    return map
  }, [allTags])

  const stageById = useMemo(() => {
    const map = new Map<string, PipelineStage>()
    for (const s of stages) map.set(s.id, s)
    return map
  }, [stages])

  const filteredTags = useMemo(() => {
    const q = tagSearch.trim().toLowerCase()
    if (!q) return allTags
    return allTags.filter((t) => t.name.toLowerCase().includes(q))
  }, [allTags, tagSearch])

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        setTagMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (searchShortcutDisabled) return
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (target) {
        const tagName = target.tagName
        if (
          tagName === 'INPUT' ||
          tagName === 'TEXTAREA' ||
          tagName === 'SELECT' ||
          target.isContentEditable ||
          Boolean(target.closest('[contenteditable="true"]'))
        ) {
          return
        }
      }
      if (document.querySelector('[role="dialog"]')) return
      e.preventDefault()
      searchInputRef.current?.focus()
      searchInputRef.current?.select()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [searchShortcutDisabled])

  const hasMetricFilter = Boolean(activeMetric && activeMetric !== 'total')
  const hasFilters =
    Boolean(searchInput) ||
    Boolean(selectedStageId) ||
    selectedTagIds.length > 0 ||
    includeArchived ||
    hasMetricFilter

  const selectedStage = selectedStageId ? stageById.get(selectedStageId) : undefined

  const handleClearTags = () => {
    if (onClearTags) {
      onClearTags()
      return
    }
    for (const id of selectedTagIds) {
      onToggleTag(id)
    }
  }

  return (
    <div className="flex flex-col gap-2.5 rounded-[14px] border border-[#e8e4d4] bg-white p-3.5 shadow-loagma-sm">
      {/* Row 1: Primary controls */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex min-w-[240px] flex-1 flex-wrap items-center gap-2">
          {/* Search input with / shortcut */}
          <div className="relative min-w-[220px] flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8a8372]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchInput}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search name, email, phone, resume..."
              aria-label="Search applications"
              className="w-full rounded-[8px] border border-[#e8e4d4] bg-[#fafaf7] py-1.5 pl-8 pr-12 text-xs text-[#1a1611] placeholder:text-[#8a8372] transition focus:border-[#d7cb75] focus:bg-white"
            />
            {searchInput ? (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#6e6859] transition hover:bg-[#f2efe4] hover:text-[#1a1611]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            ) : (
              <kbd
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 hidden -translate-y-1/2 items-center rounded border border-[#e8e4d4] bg-[#faf7ec] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#6e6859] sm:inline-flex"
              >
                /
              </kbd>
            )}
          </div>

          {/* Custom-chevron Stage select */}
          {stages.length > 0 && (
            <div className="relative">
              <select
                aria-label="Filter by stage"
                value={selectedStageId}
                onChange={(e) => onStageChange(e.target.value)}
                className="cursor-pointer appearance-none rounded-[8px] border border-[#e8e4d4] bg-white py-1.5 pl-3 pr-8 text-xs font-medium text-[#1a1611] transition hover:border-[#d7cb75]"
              >
                <option value="">All Stages</option>
                {stages.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6e6859]"
              />
            </div>
          )}

          {/* AND/OR Tag multi-select popover */}
          <div className="relative" ref={popRef}>
            <button
              type="button"
              onClick={() => setTagMenuOpen((o) => !o)}
              aria-expanded={tagMenuOpen}
              className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1.5 text-xs font-medium transition ${
                selectedTagIds.length > 0
                  ? 'border-[#702003]/35 bg-[#fbeae5]/70 text-[#702003]'
                  : 'border-[#e8e4d4] bg-white text-[#5c5648] hover:border-[#d7cb75] hover:bg-[#faf7ec] hover:text-[#1a1611]'
              }`}
            >
              <TagIcon className="h-3.5 w-3.5" />
              Tags
              {selectedTagIds.length > 0 && (
                <span className="rounded-full bg-[#702003] px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white">
                  {selectedTagIds.length} · {tagMode}
                </span>
              )}
              <ChevronDown className="h-3 w-3 opacity-70" />
            </button>

            {tagMenuOpen && (
              <div className="absolute left-0 top-full z-20 mt-1.5 w-[290px] rounded-[14px] border border-[#e8e4d4] bg-white p-3 shadow-loagma-md">
                <div className="mb-2 flex items-center justify-between border-b border-[#f0ece0] pb-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-[#5c5648]">
                    Filter by Tags
                  </span>
                  <div className="flex items-center gap-2">
                    {selectedTagIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearTags}
                        className="text-[11px] font-medium text-[#c0392b] hover:text-[#a32e22]"
                      >
                        Clear tags
                      </button>
                    )}
                    <div className="inline-flex rounded-[7px] border border-[#e8e4d4] bg-[#f2efe4] p-0.5 text-[11px]">
                      {(['OR', 'AND'] as const).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => onTagModeChange(m)}
                          className={`rounded-[5px] px-1.5 py-0.5 font-semibold transition ${
                            tagMode === m
                              ? 'bg-white text-[#702003] shadow-loagma-sm'
                              : 'text-[#5c5648] hover:text-[#1a1611]'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <div className="relative mb-2">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3 w-3 -translate-y-1/2 text-[#8a8372]" />
                  <input
                    type="text"
                    value={tagSearch}
                    onChange={(e) => setTagSearch(e.target.value)}
                    placeholder="Find tags..."
                    aria-label="Filter tag list"
                    className="w-full rounded-[8px] border border-[#e8e4d4] bg-[#fafaf7] py-1 pl-7 pr-7 text-xs text-[#1a1611] placeholder:text-[#8a8372] focus:border-[#d7cb75] focus:bg-white"
                  />
                  {tagSearch && (
                    <button
                      type="button"
                      aria-label="Clear tag filter"
                      onClick={() => setTagSearch('')}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6e6859] hover:text-[#1a1611]"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                <div className="loagma-scrollbar max-h-56 space-y-0.5 overflow-y-auto pr-0.5">
                  {filteredTags.length === 0 ? (
                    <div className="py-4 text-center text-xs text-[#6e6859]">
                      No matching tags
                    </div>
                  ) : (
                    filteredTags.map((t) => {
                      const checked = selectedTagSet.has(t.id)
                      return (
                        <label
                          key={t.id}
                          className={`flex cursor-pointer items-center justify-between rounded-[8px] px-2 py-1.5 text-xs transition ${
                            checked ? 'bg-[#faf7ec]' : 'hover:bg-[#faf7ec]/70'
                          }`}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => onToggleTag(t.id)}
                              className="rounded border-[#d7cb75] text-[#702003] accent-[#702003]"
                            />
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: t.color_hex }}
                            />
                            <span className="truncate font-medium text-[#1a1611]">{t.name}</span>
                          </span>
                          <span className="ml-2 shrink-0 text-[11px] tabular-nums text-[#6e6859]">
                            {t.usage_count ?? 0}
                          </span>
                        </label>
                      )
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Custom-chevron Sort select */}
          <div className="relative">
            <select
              aria-label="Sort applications"
              value={sort}
              onChange={(e) => onSortChange(e.target.value)}
              className="cursor-pointer appearance-none rounded-[8px] border border-[#e8e4d4] bg-white py-1.5 pl-3 pr-8 text-xs font-medium text-[#1a1611] transition hover:border-[#d7cb75]"
            >
              <option value="applied_at">Newest Applied</option>
              <option value="updated_at">Recently Moved</option>
              <option value="stage_position">Pipeline Stage</option>
            </select>
            <ChevronDown
              aria-hidden="true"
              className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6e6859]"
            />
          </div>

          {/* Archived toggle pill */}
          <button
            type="button"
            aria-pressed={includeArchived}
            onClick={() => onIncludeArchivedChange(!includeArchived)}
            className={`inline-flex items-center gap-1.5 rounded-[8px] border px-2.5 py-1.5 text-xs font-medium transition ${
              includeArchived
                ? 'border-[#702003]/35 bg-[#fbeae5] text-[#702003]'
                : 'border-[#e8e4d4] bg-white text-[#5c5648] hover:border-[#d7cb75] hover:bg-[#faf7ec] hover:text-[#1a1611]'
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            Archived
          </button>
        </div>

        {/* Table / Kanban segmented switch */}
        <div
          role="group"
          aria-label="View mode"
          className="inline-flex items-center rounded-[9px] border border-[#e8e4d4] bg-[#f2efe4] p-0.5"
        >
          <button
            type="button"
            onClick={() => onViewChange('table')}
            aria-pressed={view === 'table'}
            className={`inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-xs font-medium transition ${
              view === 'table'
                ? 'bg-white text-[#702003] shadow-loagma-sm'
                : 'text-[#5c5648] hover:text-[#1a1611]'
            }`}
          >
            <List className="h-3.5 w-3.5" />
            Table
          </button>
          <button
            type="button"
            onClick={() => onViewChange('kanban')}
            aria-pressed={view === 'kanban'}
            className={`inline-flex items-center gap-1.5 rounded-[7px] px-2.5 py-1 text-xs font-medium transition ${
              view === 'kanban'
                ? 'bg-white text-[#702003] shadow-loagma-sm'
                : 'text-[#5c5648] hover:text-[#1a1611]'
            }`}
          >
            <Columns3 className="h-3.5 w-3.5" />
            Kanban
          </button>
        </div>
      </div>

      {/* Row 2: Conditional dismissible active filter chips */}
      {hasFilters && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#f0ece0] pt-2.5">
          <span className="mr-0.5 text-[11px] font-semibold uppercase tracking-wider text-[#6e6859]">
            Active:
          </span>

          {searchInput && (
            <button
              type="button"
              onClick={() => onSearchChange('')}
              className="inline-flex items-center gap-1 rounded-full border border-[#e8e4d4] bg-[#faf7ec] px-2.5 py-0.5 text-[11px] font-medium text-[#1a1611] transition hover:border-[#d7cb75]"
            >
              <span>Search: &ldquo;{searchInput}&rdquo;</span>
              <X className="h-3 w-3 text-[#6e6859]" />
            </button>
          )}

          {hasMetricFilter && activeMetric && (
            <button
              type="button"
              onClick={() => onClearMetric?.()}
              className="inline-flex items-center gap-1 rounded-full border border-[#eaba32]/60 bg-[#fdf4d6] px-2.5 py-0.5 text-[11px] font-medium text-[#6b4a00] transition hover:border-[#d9a81f]"
            >
              <span>Status: {METRIC_LABELS[activeMetric] ?? activeMetric}</span>
              <X className="h-3 w-3 text-[#6b4a00]" />
            </button>
          )}

          {selectedStageId && (
            <button
              type="button"
              onClick={() => onStageChange('')}
              className="inline-flex items-center gap-1 rounded-full border border-[#e8e4d4] bg-[#faf7ec] px-2.5 py-0.5 text-[11px] font-medium text-[#1a1611] transition hover:border-[#d7cb75]"
            >
              <span>Stage: {selectedStage?.name ?? 'Selected'}</span>
              <X className="h-3 w-3 text-[#6e6859]" />
            </button>
          )}

          {selectedTagIds.map((tid) => {
            const tag = tagById.get(tid)
            if (!tag) return null
            return (
              <button
                key={tid}
                type="button"
                onClick={() => onToggleTag(tid)}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#e8e4d4] bg-[#faf7ec] px-2.5 py-0.5 text-[11px] font-medium text-[#1a1611] transition hover:border-[#d7cb75]"
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: tag.color_hex }}
                />
                <span>{tag.name}</span>
                <X className="h-3 w-3 text-[#6e6859]" />
              </button>
            )
          })}

          {includeArchived && (
            <button
              type="button"
              onClick={() => onIncludeArchivedChange(false)}
              className="inline-flex items-center gap-1 rounded-full border border-[#e8e4d4] bg-[#f2efe4] px-2.5 py-0.5 text-[11px] font-medium text-[#4d462e] transition hover:border-[#d7cb75]"
            >
              <span>Archived included</span>
              <X className="h-3 w-3 text-[#5c5648]" />
            </button>
          )}

          <button
            type="button"
            onClick={onClearAll}
            className="ml-auto rounded-[6px] px-2 py-0.5 text-xs font-semibold text-[#c0392b] transition hover:bg-[#fdecec] hover:text-[#a32e22]"
          >
            Reset
          </button>
        </div>
      )}
    </div>
  )
}
