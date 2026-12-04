import { useCallback, useEffect, useState } from 'react'

export interface WorkspaceUrlState {
  tab: 'applications' | 'apply'
  view: 'table' | 'kanban'
  jobId: string
  stageId: string
  q: string
  tags: string[]
  tagMode: 'AND' | 'OR'
  includeArchived: boolean
  sort: string
  appId: string
}

function readFromLocation(): WorkspaceUrlState {
  const sp = new URLSearchParams(window.location.search)
  const jobId = sp.get('jobId') ?? ''
  const rawView = sp.get('view')
  const view: 'table' | 'kanban' =
    rawView === 'kanban' && jobId ? 'kanban' : rawView === 'table' ? 'table' : jobId ? 'kanban' : 'table'
  return {
    tab: sp.get('tab') === 'apply' ? 'apply' : 'applications',
    view,
    jobId,
    stageId: sp.get('stageId') ?? '',
    q: sp.get('q') ?? '',
    tags: sp.get('tags') ? sp.get('tags')!.split(',').filter(Boolean) : [],
    tagMode: sp.get('tagMode') === 'AND' ? 'AND' : 'OR',
    includeArchived: sp.get('archived') === '1',
    sort: sp.get('sort') ?? 'applied_at',
    appId: sp.get('appId') ?? '',
  }
}

export function useUrlWorkspaceState() {
  const [state, setState] = useState<WorkspaceUrlState>(readFromLocation)

  useEffect(() => {
    const onPop = () => setState(readFromLocation())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const patchState = useCallback((patch: Partial<WorkspaceUrlState>) => {
    setState((prev) => {
      const next = { ...prev, ...patch }
      const sp = new URLSearchParams()
      if (next.tab !== 'applications') sp.set('tab', next.tab)
      if (next.jobId) sp.set('jobId', next.jobId)
      if (next.view) sp.set('view', next.view)
      if (next.stageId) sp.set('stageId', next.stageId)
      if (next.q) sp.set('q', next.q)
      if (next.tags.length > 0) {
        sp.set('tags', next.tags.join(','))
        sp.set('tagMode', next.tagMode)
      }
      if (next.includeArchived) sp.set('archived', '1')
      if (next.sort && next.sort !== 'applied_at') sp.set('sort', next.sort)
      if (next.appId) sp.set('appId', next.appId)
      const qs = sp.toString()
      const url = `${window.location.pathname}${qs ? `?${qs}` : ''}`
      window.history.replaceState(null, '', url)
      return next
    })
  }, [])

  return [state, patchState] as const
}

export function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    if (value === '') {
      setDebounced(value)
      return
    }
    const timer = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(timer)
  }, [value, delayMs])
  return debounced
}
