import { useEffect, useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ApiError,
  archiveApplication,
  attachTag,
  createNote,
  createTag,
  deleteNote,
  detachTag,
  fetchApplicationDetail,
  fetchApplications,
  fetchEmailLogs,
  fetchJobs,
  fetchTags,
  moveStage,
  sendManualEmail,
  undoStageMove,
  updateNote,
} from './api/client'
import { ApplicationDetailDrawer } from './components/ApplicationDetailDrawer'
import { ApplicationsTableView } from './components/ApplicationsTableView'
import { EmailOutboxDrawer } from './components/EmailOutboxDrawer'
import { FilterToolbar } from './components/FilterToolbar'
import { KanbanBoardView } from './components/KanbanBoardView'
import { PipelineMetricsStrip } from './components/PipelineMetricsStrip'
import { PublicApplySimulatorPage } from './components/PublicApplySimulatorPage'
import { StageTransitionModal } from './components/StageTransitionModal'
import { ToastProvider, useToast } from './components/ToastProvider'
import { TopNavbar } from './components/TopNavbar'
import { useDebouncedValue, useUrlWorkspaceState } from './hooks/useWorkspaceState'
import type { ApplicationSummary, Job, PipelineStage } from './types/ats'

type MetricFilterKey = 'total' | 'active' | 'offer' | 'hired' | 'rejected'

interface PendingMove {
  applicationId: string
  candidateName: string
  jobTitle: string
  version: number
  currentStage: PipelineStage
  targetStage: PipelineStage
}

function WorkspaceApp() {
  const queryClient = useQueryClient()
  const { pushToast } = useToast()
  const [urlState, patchUrl] = useUrlWorkspaceState()
  const [searchDraft, setSearchDraft] = useState(urlState.q)
  const debouncedQ = useDebouncedValue(searchDraft, 250)
  const [metricFilter, setMetricFilter] = useState<MetricFilterKey>('total')
  const [outboxOpen, setOutboxOpen] = useState(false)
  const [pendingMove, setPendingMove] = useState<PendingMove | null>(null)
  const [moveError, setMoveError] = useState<string | null>(null)

  useEffect(() => {
    if (debouncedQ !== urlState.q) {
      patchUrl({ q: debouncedQ })
    }
  }, [debouncedQ, urlState.q, patchUrl])

  const jobsQuery = useQuery({
    queryKey: ['jobs'],
    queryFn: fetchJobs,
  })
  const tagsQuery = useQuery({
    queryKey: ['tags'],
    queryFn: fetchTags,
  })
  const emailOutboxQuery = useQuery({
    queryKey: ['email-logs'],
    queryFn: () => fetchEmailLogs(),
  })

  const jobs = jobsQuery.data ?? []
  const jobById = useMemo(() => {
    const map = new Map<string, Job>()
    for (const j of jobs) map.set(j.id, j)
    return map
  }, [jobs])
  const selectedJob = urlState.jobId ? jobById.get(urlState.jobId) : undefined
  const activeStages = selectedJob?.stages ?? []

  const statusParam =
    metricFilter === 'active' || metricFilter === 'offer'
      ? 'ACTIVE'
      : metricFilter === 'hired'
        ? 'HIRED'
        : metricFilter === 'rejected'
          ? 'REJECTED'
          : undefined

  const appsQuery = useQuery({
    queryKey: [
      'applications',
      {
        q: urlState.q,
        jobId: urlState.jobId,
        stageId: urlState.stageId,
        status: statusParam ?? '',
        metricFilter,
        tags: urlState.tags,
        tagMode: urlState.tagMode,
        includeArchived: urlState.includeArchived,
        sort: urlState.sort,
      },
    ],
    queryFn: () =>
      fetchApplications({
        q: urlState.q || undefined,
        job_id: urlState.jobId || undefined,
        stage_id: urlState.stageId || undefined,
        status: statusParam,
        tags: urlState.tags,
        tag_mode: urlState.tagMode,
        include_archived: urlState.includeArchived,
        sort: urlState.sort,
      }),
  })

  const displayedItems = useMemo(() => {
    const items = appsQuery.data?.items ?? []
    if (metricFilter === 'offer') {
      return items.filter((item) => item.current_stage_slug.includes('offer'))
    }
    return items
  }, [appsQuery.data?.items, metricFilter])

  const detailQuery = useQuery({
    queryKey: ['application', urlState.appId],
    queryFn: () => fetchApplicationDetail(urlState.appId),
    enabled: Boolean(urlState.appId),
  })

  const invalidateForNote = (appId: string) => {
    queryClient.invalidateQueries({ queryKey: ['applications'] })
    queryClient.invalidateQueries({ queryKey: ['application', appId] })
  }

  const invalidateForTag = (appId: string) => {
    queryClient.invalidateQueries({ queryKey: ['applications'] })
    queryClient.invalidateQueries({ queryKey: ['tags'] })
    queryClient.invalidateQueries({ queryKey: ['application', appId] })
  }

  const invalidateForEmail = (appId: string) => {
    queryClient.invalidateQueries({ queryKey: ['email-logs'] })
    queryClient.invalidateQueries({ queryKey: ['application', appId] })
  }

  const invalidateForStageMove = (appId: string) => {
    queryClient.invalidateQueries({ queryKey: ['applications'] })
    queryClient.invalidateQueries({ queryKey: ['jobs'] })
    queryClient.invalidateQueries({ queryKey: ['email-logs'] })
    queryClient.invalidateQueries({ queryKey: ['application', appId] })
  }

  const invalidateForIntake = () => {
    queryClient.invalidateQueries({ queryKey: ['applications'] })
    queryClient.invalidateQueries({ queryKey: ['jobs'] })
    queryClient.invalidateQueries({ queryKey: ['email-logs'] })
  }

  const undoMutation = useMutation({
    mutationFn: (appId: string) => undoStageMove(appId),
    onSuccess: (updated) => {
      queryClient.setQueryData(['application', updated.id], updated)
      invalidateForStageMove(updated.id)
      pushToast(`Reverted ${updated.applicant.full_name} back to ${updated.current_stage.name}`)
    },
    onError: (err) => {
      pushToast(err instanceof ApiError ? err.message : 'Undo failed', 'error')
    },
  })

  const moveMutation = useMutation({
    mutationFn: (vars: {
      appId: string
      toStageId: string
      version: number
      reason: string
      logSimulatedEmail: boolean
    }) =>
      moveStage(vars.appId, {
        to_stage_id: vars.toStageId,
        expected_version: vars.version,
        reason: vars.reason || undefined,
        log_simulated_email: vars.logSimulatedEmail,
      }),
    onSuccess: (updated) => {
      queryClient.setQueryData(['application', updated.id], updated)
      invalidateForStageMove(updated.id)
      setPendingMove(null)
      setMoveError(null)
      pushToast(
        `Moved ${updated.applicant.full_name} to ${updated.current_stage.name}`,
        'success',
        {
          label: 'Undo',
          onClick: () => undoMutation.mutate(updated.id),
        }
      )
    },
    onError: (err) => {
      setMoveError(err instanceof ApiError ? err.message : 'Failed to move stage.')
    },
  })

  function handleSelectJob(jobId: string) {
    setMetricFilter('total')
    patchUrl({
      jobId,
      stageId: '',
      view: jobId ? urlState.view : 'table',
    })
  }

  function handleSelectMetric(key: MetricFilterKey) {
    const next = key === metricFilter || key === 'total' ? 'total' : key
    setMetricFilter(next)
    if (next !== 'total' && urlState.stageId) {
      patchUrl({ stageId: '' })
    }
  }

  function handleClearAll() {
    setSearchDraft('')
    setMetricFilter('total')
    patchUrl({
      q: '',
      stageId: '',
      tags: [],
      includeArchived: false,
    })
  }

  function handleViewChange(view: 'table' | 'kanban') {
    if (view === 'kanban' && !urlState.jobId && jobs.length > 0) {
      patchUrl({ view: 'kanban', jobId: jobs[0].id, stageId: '' })
      return
    }
    patchUrl({ view })
  }

  function openMoveFromSummary(app: ApplicationSummary, targetStage: PipelineStage) {
    const job = jobById.get(app.job_id)
    const currentStage = job?.stages.find((s) => s.id === app.current_stage_id)
    if (!currentStage) return
    setMoveError(null)
    setPendingMove({
      applicationId: app.id,
      candidateName: app.applicant_name,
      jobTitle: app.job_title,
      version: app.version,
      currentStage,
      targetStage,
    })
  }

  const runAction = async <T,>(
    fn: () => Promise<T>,
    errorFallback: string,
    rethrow = false
  ): Promise<T | undefined> => {
    try {
      return await fn()
    } catch (err) {
      pushToast(err instanceof ApiError ? err.message : errorFallback, 'error')
      if (rethrow) throw err
      return undefined
    }
  }

  const metrics = appsQuery.data?.metrics ?? {
    total: 0,
    active: 0,
    offer: 0,
    hired: 0,
    rejected: 0,
  }

  return (
    <div className="min-h-screen bg-[#fafaf7] text-[#1a1611]">
      <TopNavbar
        jobs={jobs}
        selectedJobId={urlState.jobId}
        onSelectJob={handleSelectJob}
        activeTab={urlState.tab}
        onSelectTab={(tab) => patchUrl({ tab })}
        outboxCount={emailOutboxQuery.data?.total ?? 0}
        onOpenOutbox={() => {
          queryClient.invalidateQueries({ queryKey: ['email-logs'] })
          setOutboxOpen(true)
        }}
      />

      <main className="mx-auto max-w-[1440px] space-y-4 px-4 py-5 sm:px-6">
        {urlState.tab === 'apply' ? (
          <PublicApplySimulatorPage
            jobs={jobs}
            onCreated={invalidateForIntake}
            onSubmitted={(appId, jobId) => {
              invalidateForIntake()
              patchUrl({ tab: 'applications', jobId, appId })
            }}
          />
        ) : (
          <>
            <PipelineMetricsStrip
              metrics={metrics}
              jobTitle={selectedJob?.title}
              activeMetric={metricFilter}
              onSelectMetric={handleSelectMetric}
            />

            <FilterToolbar
              searchInput={searchDraft}
              onSearchChange={setSearchDraft}
              view={urlState.view}
              onViewChange={handleViewChange}
              stages={activeStages}
              selectedStageId={urlState.stageId}
              onStageChange={(stageId) => {
                if (stageId) setMetricFilter('total')
                patchUrl({ stageId })
              }}
              allTags={tagsQuery.data ?? []}
              selectedTagIds={urlState.tags}
              tagMode={urlState.tagMode}
              onToggleTag={(tagId) => {
                const exists = urlState.tags.includes(tagId)
                patchUrl({
                  tags: exists
                    ? urlState.tags.filter((t) => t !== tagId)
                    : [...urlState.tags, tagId],
                })
              }}
              onClearTags={() => patchUrl({ tags: [] })}
              onTagModeChange={(tagMode) => patchUrl({ tagMode })}
              sort={urlState.sort}
              onSortChange={(sort) => patchUrl({ sort })}
              includeArchived={urlState.includeArchived}
              onIncludeArchivedChange={(includeArchived) =>
                patchUrl({ includeArchived })
              }
              activeMetric={metricFilter !== 'total' ? metricFilter : undefined}
              onClearMetric={() => setMetricFilter('total')}
              searchShortcutDisabled={Boolean(urlState.appId || pendingMove || outboxOpen)}
              onClearAll={handleClearAll}
            />

            {urlState.view === 'kanban' && selectedJob ? (
              <KanbanBoardView
                stages={activeStages}
                items={displayedItems}
                isLoading={appsQuery.isLoading}
                onSelectApplication={(appId) => patchUrl({ appId })}
                onRequestStageMove={openMoveFromSummary}
              />
            ) : (
              <ApplicationsTableView
                items={displayedItems}
                isLoading={appsQuery.isLoading}
                selectedAppId={urlState.appId}
                onSelectApplication={(appId) => patchUrl({ appId })}
                onClearFilters={handleClearAll}
              />
            )}
          </>
        )}
      </main>

      {urlState.appId && (
        <ApplicationDetailDrawer
          key={urlState.appId}
          detail={detailQuery.data}
          isLoading={detailQuery.isLoading}
          isError={detailQuery.isError}
          disableEscape={Boolean(pendingMove)}
          allTags={tagsQuery.data ?? []}
          onClose={() => patchUrl({ appId: '' })}
          onSelectApplication={(appId) => patchUrl({ appId })}
          onRequestStageMove={(targetStage) => {
            const d = detailQuery.data
            if (!d) return
            setMoveError(null)
            setPendingMove({
              applicationId: d.id,
              candidateName: d.applicant.full_name,
              jobTitle: d.job.title,
              version: d.version,
              currentStage: d.current_stage,
              targetStage,
            })
          }}
          onUndoMove={() => {
            if (detailQuery.data) undoMutation.mutate(detailQuery.data.id)
          }}
          isUndoing={undoMutation.isPending}
          onToggleArchive={(archived) =>
            runAction(async () => {
              const d = detailQuery.data
              if (!d) return
              const updated = await archiveApplication(d.id, archived, d.version)
              queryClient.setQueryData(['application', d.id], updated)
              invalidateForStageMove(d.id)
              pushToast(archived ? 'Application archived' : 'Application restored')
            }, 'Failed to update archive state')
          }
          onAttachTag={(tagId) =>
            runAction(async () => {
              if (!urlState.appId) return
              await attachTag(urlState.appId, tagId)
              invalidateForTag(urlState.appId)
            }, 'Failed to attach tag')
          }
          onDetachTag={(tagId) =>
            runAction(async () => {
              if (!urlState.appId) return
              await detachTag(urlState.appId, tagId)
              invalidateForTag(urlState.appId)
            }, 'Failed to detach tag')
          }
          onCreateTag={async (name, colorHex) => {
            const res = await runAction(async () => {
              const created = await createTag(name, colorHex)
              invalidateForTag(urlState.appId)
              return created
            }, 'Failed to create tag', true)
            return res!
          }}
          onCreateNote={async (payload) => {
            await runAction(async () => {
              if (!urlState.appId) return
              await createNote(urlState.appId, payload)
              invalidateForNote(urlState.appId)
              pushToast('Note added')
            }, 'Failed to add note')
          }}
          onUpdateNote={async (noteId, payload) => {
            await runAction(async () => {
              await updateNote(noteId, payload)
              if (urlState.appId) invalidateForNote(urlState.appId)
            }, 'Failed to update note')
          }}
          onDeleteNote={async (noteId) => {
            await runAction(async () => {
              await deleteNote(noteId)
              if (urlState.appId) invalidateForNote(urlState.appId)
              pushToast('Note deleted')
            }, 'Failed to delete note')
          }}
          onSendManualEmail={async (payload) => {
            await runAction(async () => {
              if (!urlState.appId) return
              await sendManualEmail(urlState.appId, payload)
              invalidateForEmail(urlState.appId)
              pushToast('Simulated email logged to Outbox')
            }, 'Failed to log simulated email')
          }}
        />
      )}

      {pendingMove && (
        <StageTransitionModal
          candidateName={pendingMove.candidateName}
          jobTitle={pendingMove.jobTitle}
          currentStage={pendingMove.currentStage}
          targetStage={pendingMove.targetStage}
          isSubmitting={moveMutation.isPending}
          errorMessage={moveError}
          onConfirm={(reason, logSimulatedEmail) =>
            moveMutation.mutate({
              appId: pendingMove.applicationId,
              toStageId: pendingMove.targetStage.id,
              version: pendingMove.version,
              reason,
              logSimulatedEmail,
            })
          }
          onClose={() => {
            setPendingMove(null)
            setMoveError(null)
          }}
        />
      )}

      <EmailOutboxDrawer
        open={outboxOpen}
        logs={emailOutboxQuery.data?.items ?? []}
        isLoading={emailOutboxQuery.isLoading}
        onClose={() => setOutboxOpen(false)}
        onOpenApplication={(appId) => patchUrl({ tab: 'applications', appId })}
      />
    </div>
  )
}

export default function App() {
  return (
    <ToastProvider>
      <WorkspaceApp />
    </ToastProvider>
  )
}
