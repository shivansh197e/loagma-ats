import { useEffect, useState } from 'react'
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
import type { ApplicationSummary, PipelineStage } from './types/ats'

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
  const selectedJob = jobs.find((j) => j.id === urlState.jobId)
  const activeStages = selectedJob?.stages ?? []

  const appsQuery = useQuery({
    queryKey: [
      'applications',
      {
        q: urlState.q,
        jobId: urlState.jobId,
        stageId: urlState.stageId,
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
        tags: urlState.tags,
        tag_mode: urlState.tagMode,
        include_archived: urlState.includeArchived,
        sort: urlState.sort,
      }),
  })

  const detailQuery = useQuery({
    queryKey: ['application', urlState.appId],
    queryFn: () => fetchApplicationDetail(urlState.appId),
    enabled: Boolean(urlState.appId),
  })

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ['applications'] })
    queryClient.invalidateQueries({ queryKey: ['jobs'] })
    queryClient.invalidateQueries({ queryKey: ['tags'] })
    queryClient.invalidateQueries({ queryKey: ['email-logs'] })
    if (urlState.appId) {
      queryClient.invalidateQueries({ queryKey: ['application', urlState.appId] })
    }
  }

  const undoMutation = useMutation({
    mutationFn: (appId: string) => undoStageMove(appId),
    onSuccess: (updated) => {
      queryClient.setQueryData(['application', updated.id], updated)
      invalidateAll()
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
      invalidateAll()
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
    patchUrl({
      jobId,
      stageId: '',
      view: jobId ? urlState.view : 'table',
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
    const job = jobs.find((j) => j.id === app.job_id)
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

  const metrics = appsQuery.data?.metrics ?? {
    total: 0,
    active: 0,
    offer: 0,
    hired: 0,
    rejected: 0,
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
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

      <main className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 space-y-4">
        {urlState.tab === 'apply' ? (
          <PublicApplySimulatorPage
            jobs={jobs}
            onCreated={invalidateAll}
            onSubmitted={(appId, jobId) => {
              invalidateAll()
              patchUrl({ tab: 'applications', jobId, appId })
            }}
          />
        ) : (
          <>
            <PipelineMetricsStrip
              metrics={metrics}
              jobTitle={selectedJob?.title}
            />

            <FilterToolbar
              searchInput={searchDraft}
              onSearchChange={setSearchDraft}
              view={urlState.view}
              onViewChange={handleViewChange}
              stages={activeStages}
              selectedStageId={urlState.stageId}
              onStageChange={(stageId) => patchUrl({ stageId })}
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
              onTagModeChange={(tagMode) => patchUrl({ tagMode })}
              sort={urlState.sort}
              onSortChange={(sort) => patchUrl({ sort })}
              includeArchived={urlState.includeArchived}
              onIncludeArchivedChange={(includeArchived) =>
                patchUrl({ includeArchived })
              }
              onClearAll={() => {
                setSearchDraft('')
                patchUrl({
                  q: '',
                  stageId: '',
                  tags: [],
                  includeArchived: false,
                })
              }}
            />

            {urlState.view === 'kanban' && selectedJob ? (
              <KanbanBoardView
                stages={activeStages}
                items={appsQuery.data?.items ?? []}
                isLoading={appsQuery.isLoading}
                onSelectApplication={(appId) => patchUrl({ appId })}
                onRequestStageMove={openMoveFromSummary}
              />
            ) : (
              <ApplicationsTableView
                items={appsQuery.data?.items ?? []}
                isLoading={appsQuery.isLoading}
                onSelectApplication={(appId) => patchUrl({ appId })}
              />
            )}
          </>
        )}
      </main>

      {urlState.appId && (
        <ApplicationDetailDrawer
          detail={detailQuery.data}
          isLoading={detailQuery.isLoading}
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
          onToggleArchive={async (archived) => {
            const d = detailQuery.data
            if (!d) return
            const updated = await archiveApplication(d.id, archived, d.version)
            queryClient.setQueryData(['application', d.id], updated)
            invalidateAll()
            pushToast(archived ? 'Application archived' : 'Application restored')
          }}
          onAttachTag={async (tagId) => {
            if (!urlState.appId) return
            await attachTag(urlState.appId, tagId)
            invalidateAll()
          }}
          onDetachTag={async (tagId) => {
            if (!urlState.appId) return
            await detachTag(urlState.appId, tagId)
            invalidateAll()
          }}
          onCreateTag={async (name, colorHex) => {
            const created = await createTag(name, colorHex)
            invalidateAll()
            return created
          }}
          onCreateNote={async (payload) => {
            if (!urlState.appId) return
            await createNote(urlState.appId, payload)
            invalidateAll()
            pushToast('Note added')
          }}
          onUpdateNote={async (noteId, payload) => {
            await updateNote(noteId, payload)
            invalidateAll()
          }}
          onDeleteNote={async (noteId) => {
            await deleteNote(noteId)
            invalidateAll()
            pushToast('Note deleted')
          }}
          onSendManualEmail={async (payload) => {
            if (!urlState.appId) return
            await sendManualEmail(urlState.appId, payload)
            invalidateAll()
            pushToast('Simulated email logged to Outbox')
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
