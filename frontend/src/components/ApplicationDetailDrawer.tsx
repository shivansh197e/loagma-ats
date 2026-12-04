import { useMemo, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Layers,
  Mail,
  MessageSquare,
  Pencil,
  Pin,
  Plus,
  RotateCcw,
  Send,
  Tag as TagIcon,
  Trash2,
  X,
} from 'lucide-react'
import type { ApplicationDetail, EmailLog, PipelineStage, Tag } from '../types/ats'
import { getResumeUrl } from '../api/client'
import {
  formatDateTime,
  formatFileSize,
  stageBadgeClasses,
} from '../utils/format'

interface ApplicationDetailDrawerProps {
  detail: ApplicationDetail | undefined
  isLoading: boolean
  isError?: boolean
  allTags: Tag[]
  onClose: () => void
  onSelectApplication: (appId: string) => void
  onRequestStageMove: (targetStage: PipelineStage) => void
  onUndoMove: () => void
  isUndoing: boolean
  onToggleArchive: (archived: boolean) => void
  onAttachTag: (tagId: string) => void
  onDetachTag: (tagId: string) => void
  onCreateTag: (name: string, colorHex: string) => Promise<Tag>
  onCreateNote: (payload: {
    body: string
    applicant_wide: boolean
    is_pinned: boolean
  }) => Promise<void>
  onUpdateNote: (
    noteId: string,
    payload: { body?: string; is_pinned?: boolean }
  ) => Promise<void>
  onDeleteNote: (noteId: string) => Promise<void>
  onSendManualEmail: (payload: {
    subject: string
    body_text: string
  }) => Promise<void>
}

const TAG_COLORS = ['#4F46E5', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899', '#EF4444']

export function ApplicationDetailDrawer({
  detail,
  isLoading,
  isError,
  allTags,
  onClose,
  onSelectApplication,
  onRequestStageMove,
  onUndoMove,
  isUndoing,
  onToggleArchive,
  onAttachTag,
  onDetachTag,
  onCreateTag,
  onCreateNote,
  onUpdateNote,
  onDeleteNote,
  onSendManualEmail,
}: ApplicationDetailDrawerProps) {
  const [rightTab, setRightTab] = useState<'timeline' | 'notes'>('timeline')
  const [coverOpen, setCoverOpen] = useState(true)
  const [showNewTag, setShowNewTag] = useState(false)
  const [newTagName, setNewTagName] = useState('')
  const [newTagColor, setNewTagColor] = useState(TAG_COLORS[0])

  const [noteBody, setNoteBody] = useState('')
  const [noteApplicantWide, setNoteApplicantWide] = useState(false)
  const [notePinned, setNotePinned] = useState(false)
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [editingBody, setEditingBody] = useState('')

  const [showEmailForm, setShowEmailForm] = useState(false)
  const [emailSubject, setEmailSubject] = useState('')
  const [emailBody, setEmailBody] = useState('')

  const availableTags = useMemo(() => {
    const attached = new Set((detail?.tags ?? []).map((t) => t.id))
    return allTags.filter((t) => !attached.has(t.id))
  }, [allTags, detail?.tags])

  const { emailsByTransitionId, standaloneEmails } = useMemo(() => {
    const byTr = new Map<string, EmailLog[]>()
    const standalone: EmailLog[] = []
    for (const em of detail?.email_logs ?? []) {
      if (em.transition_id) {
        const list = byTr.get(em.transition_id)
        if (list) list.push(em)
        else byTr.set(em.transition_id, [em])
      } else {
        standalone.push(em)
      }
    }
    return { emailsByTransitionId: byTr, standaloneEmails: standalone }
  }, [detail?.email_logs])

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/40 backdrop-blur-[1px]">
      <div className="flex h-full w-full max-w-[1140px] flex-col bg-white shadow-2xl">
        {/* Top Drawer Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-6 py-4">
          {isError ? (
            <div className="flex w-full items-center justify-between">
              <span className="text-xs font-medium text-rose-700">
                Application not found or failed to load.
              </span>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <X className="h-3.5 w-3.5" />
                Close
              </button>
            </div>
          ) : isLoading || !detail ? (
            <div className="flex w-full items-center justify-between">
              <span className="text-xs text-slate-500">Loading candidate dossier...</span>
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-base font-semibold text-slate-900">
                    {detail.applicant.full_name}
                  </h2>
                  <span
                    className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${stageBadgeClasses(
                      detail.current_stage.stage_type,
                      detail.current_stage.slug
                    )}`}
                  >
                    {detail.current_stage.name}
                  </span>
                  {detail.archived_at && (
                    <span className="rounded-md bg-slate-200 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                      Archived
                    </span>
                  )}
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                  <span>{detail.job.title}</span>
                  <span>·</span>
                  <span>{detail.applicant.email}</span>
                  <span>·</span>
                  <span>{detail.applicant.phone}</span>
                  <span>·</span>
                  <span>Applied {formatDateTime(detail.applied_at)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Move application to stage"
                  value=""
                  onChange={(e) => {
                    const target = detail.job_stages.find((s) => s.id === e.target.value)
                    if (target) onRequestStageMove(target)
                  }}
                  className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="" disabled>
                    Move Stage →
                  </option>
                  {detail.job_stages
                    .filter((s) => s.id !== detail.current_stage.id)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>

                <button
                  type="button"
                  disabled={!detail.can_undo || isUndoing}
                  onClick={onUndoMove}
                  title={
                    detail.can_undo
                      ? 'Undo last stage move'
                      : 'No recent move in session to undo'
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Undo Move
                </button>

                <button
                  type="button"
                  onClick={() => onToggleArchive(!detail.archived_at)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  {detail.archived_at ? (
                    <>
                      <ArchiveRestore className="h-3.5 w-3.5" />
                      Restore
                    </>
                  ) : (
                    <>
                      <Archive className="h-3.5 w-3.5" />
                      Archive
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </>
          )}
        </div>

        {/* Body: 2-Pane Split */}
        {detail && !isLoading && (
          <div className="flex flex-1 min-h-0 flex-col lg:flex-row overflow-y-auto lg:overflow-hidden divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            {/* Left Pane: Cross-Role History, Cover Letter & Inline PDF Resume */}
            <div className="flex flex-none lg:flex-1 flex-col lg:min-h-0 lg:overflow-y-auto p-5 space-y-4 bg-slate-50/40">
              {detail.other_applications.length > 0 && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-indigo-950">
                    <Layers className="h-3.5 w-3.5 text-indigo-600" />
                    Also applied to {detail.other_applications.length} other Loagma role
                    {detail.other_applications.length > 1 ? 's' : ''}:
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {detail.other_applications.map((other) => (
                      <button
                        key={other.id}
                        type="button"
                        onClick={() => onSelectApplication(other.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-xs font-medium text-indigo-800 shadow-sm hover:bg-indigo-100/60"
                      >
                        <span>{other.job_title}</span>
                        <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700">
                          {other.stage_name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Cover Letter */}
              <div className="rounded-xl border border-slate-200 bg-white shadow-sm">
                <button
                  type="button"
                  onClick={() => setCoverOpen((o) => !o)}
                  className="flex w-full items-center justify-between px-4 py-2.5 text-left"
                >
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800">
                    <FileText className="h-3.5 w-3.5 text-indigo-600" />
                    Cover Letter
                  </span>
                  {coverOpen ? (
                    <ChevronDown className="h-4 w-4 text-slate-400" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  )}
                </button>
                {coverOpen && (
                  <div className="border-t border-slate-100 px-4 py-3 text-xs leading-relaxed text-slate-700">
                    {detail.has_cover_letter ? (
                      <p className="whitespace-pre-wrap">{detail.cover_letter_display}</p>
                    ) : (
                      <p className="italic text-slate-400">{detail.cover_letter_display}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Inline PDF Resume Viewer */}
              <div className="flex flex-1 min-h-[420px] flex-col rounded-xl border border-slate-200 bg-white shadow-sm overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                  <div className="min-w-0">
                    <span className="text-xs font-semibold text-slate-800 truncate block">
                      {detail.resume.original_filename}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      PDF · {formatFileSize(detail.resume.size_bytes)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={getResumeUrl(detail.resume.id, 'inline')}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Open Tab
                    </a>
                    <a
                      href={getResumeUrl(detail.resume.id, 'attachment')}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-slate-800"
                    >
                      <Download className="h-3 w-3" />
                      Download
                    </a>
                  </div>
                </div>
                <iframe
                  title={`Resume for ${detail.applicant.full_name}`}
                  src={getResumeUrl(detail.resume.id, 'inline')}
                  className="h-full w-full flex-1 bg-slate-100 min-h-[440px]"
                />
              </div>
            </div>

            {/* Right Pane: Pinned TagManager + Timeline / Notes */}
            <div className="flex w-full lg:w-[440px] shrink-0 flex-col lg:min-h-0 bg-white">
              {/* Pinned Tag Manager */}
              <div className="border-b border-slate-200 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                    <TagIcon className="h-3.5 w-3.5 text-indigo-600" />
                    Tags
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewTag((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-800"
                  >
                    <Plus className="h-3 w-3" />
                    New Tag
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {detail.tags.map((tag) => (
                    <span
                      key={tag.id}
                      className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-medium text-slate-700"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: tag.color_hex }}
                      />
                      {tag.name}
                      <button
                        type="button"
                        onClick={() => onDetachTag(tag.id)}
                        className="ml-0.5 text-slate-400 hover:text-rose-600"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}

                  <select
                    aria-label="Attach existing tag"
                    value=""
                    onChange={(e) => {
                      if (e.target.value) onAttachTag(e.target.value)
                    }}
                    className="rounded-full border border-dashed border-slate-300 bg-white px-2.5 py-0.5 text-[11px] font-medium text-slate-500 hover:border-indigo-400 focus:outline-none"
                  >
                    <option value="" disabled>
                      + Attach tag
                    </option>
                    {availableTags.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                </div>

                {showNewTag && (
                  <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                    <input
                      type="text"
                      value={newTagName}
                      onChange={(e) => setNewTagName(e.target.value)}
                      placeholder="Tag name..."
                      className="flex-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs focus:border-indigo-500 focus:outline-none"
                    />
                    <div className="flex items-center gap-1">
                      {TAG_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setNewTagColor(c)}
                          className={`h-4 w-4 rounded-full ${
                            newTagColor === c ? 'ring-2 ring-offset-1 ring-slate-900' : ''
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!newTagName.trim()) return
                        const created = await onCreateTag(newTagName.trim(), newTagColor)
                        onAttachTag(created.id)
                        setNewTagName('')
                        setShowNewTag(false)
                      }}
                      className="rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-indigo-700"
                    >
                      Add
                    </button>
                  </div>
                )}
              </div>

              {/* Right Tabs */}
              <div className="flex border-b border-slate-200 px-4">
                <button
                  type="button"
                  onClick={() => setRightTab('timeline')}
                  className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition ${
                    rightTab === 'timeline'
                      ? 'border-indigo-600 text-indigo-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  Audit Timeline ({detail.transitions.length + detail.email_logs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setRightTab('notes')}
                  className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition ${
                    rightTab === 'notes'
                      ? 'border-indigo-600 text-indigo-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Notes ({detail.notes.length})
                </button>
              </div>

              {/* Right Tab Body */}
              <div className="flex-1 overflow-y-auto p-4">
                {rightTab === 'timeline' ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                        Chronological Audit & Outbox
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowEmailForm((v) => !v)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:text-indigo-800"
                      >
                        <Mail className="h-3 w-3" />
                        Log Manual Email
                      </button>
                    </div>

                    {showEmailForm && (
                      <div className="space-y-2 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3">
                        <input
                          type="text"
                          value={emailSubject}
                          onChange={(e) => setEmailSubject(e.target.value)}
                          placeholder="Email subject..."
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                        />
                        <textarea
                          rows={3}
                          value={emailBody}
                          onChange={(e) => setEmailBody(e.target.value)}
                          placeholder="Write message to log in Simulated Outbox..."
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-indigo-500 focus:outline-none"
                        />
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setShowEmailForm(false)}
                            className="text-xs text-slate-500"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              if (!emailSubject.trim() || !emailBody.trim()) return
                              await onSendManualEmail({
                                subject: emailSubject.trim(),
                                body_text: emailBody.trim(),
                              })
                              setEmailSubject('')
                              setEmailBody('')
                              setShowEmailForm(false)
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white hover:bg-indigo-700"
                          >
                            <Send className="h-3 w-3" />
                            Log Email
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="space-y-3">
                      {detail.transitions.map((tr) => {
                        const linkedEmails = emailsByTransitionId.get(tr.id) ?? []
                        return (
                          <div
                            key={tr.id}
                            className="relative rounded-xl border border-slate-200 bg-slate-50/60 p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-900">
                                {tr.from_stage_name
                                  ? `${tr.from_stage_name} → ${tr.to_stage_name}`
                                  : `Entered ${tr.to_stage_name}`}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {formatDateTime(tr.transitioned_at)}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-500">
                              By {tr.actor_name}
                            </div>
                            {tr.reason && (
                              <div className="mt-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[11px] text-slate-700 border border-slate-200/70">
                                {tr.reason}
                              </div>
                            )}
                            {linkedEmails.map((em) => (
                              <div
                                key={em.id}
                                className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50/70 p-2 text-[11px]"
                              >
                                <div className="flex items-center gap-1.5 font-semibold text-emerald-900">
                                  <Mail className="h-3 w-3" />
                                  Simulated Email: {em.subject}
                                </div>
                              </div>
                            ))}
                          </div>
                        )
                      })}

                      {standaloneEmails.map((em) => (
                          <div
                            key={em.id}
                            className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-900">
                                <Mail className="h-3.5 w-3.5" />
                                {em.subject}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {formatDateTime(em.created_at)}
                              </span>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap text-[11px] text-slate-700">
                              {em.body_text}
                            </p>
                          </div>
                        ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2.5">
                      <textarea
                        rows={3}
                        value={noteBody}
                        onChange={(e) => setNoteBody(e.target.value)}
                        placeholder="Add internal review note..."
                        className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-3 text-[11px] text-slate-600">
                          <label className="inline-flex cursor-pointer items-center gap-1">
                            <input
                              type="checkbox"
                              checked={notePinned}
                              onChange={(e) => setNotePinned(e.target.checked)}
                              className="rounded border-slate-300 text-indigo-600"
                            />
                            Pin
                          </label>
                          <label className="inline-flex cursor-pointer items-center gap-1">
                            <input
                              type="checkbox"
                              checked={noteApplicantWide}
                              onChange={(e) => setNoteApplicantWide(e.target.checked)}
                              className="rounded border-slate-300 text-indigo-600"
                            />
                            Show across all jobs
                          </label>
                        </div>
                        <button
                          type="button"
                          disabled={!noteBody.trim()}
                          onClick={async () => {
                            await onCreateNote({
                              body: noteBody.trim(),
                              applicant_wide: noteApplicantWide,
                              is_pinned: notePinned,
                            })
                            setNoteBody('')
                            setNotePinned(false)
                            setNoteApplicantWide(false)
                          }}
                          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-40"
                        >
                          Save Note
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      {detail.notes.length === 0 && (
                        <p className="py-6 text-center text-xs text-slate-400">
                          No internal notes yet.
                        </p>
                      )}
                      {detail.notes.map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-xl border p-3 text-xs ${
                            n.is_pinned
                              ? 'border-amber-200 bg-amber-50/40'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-slate-800">
                                {n.author_name}
                              </span>
                              {n.application_id === null && (
                                <span className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-700">
                                  Applicant-wide
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                title={n.is_pinned ? 'Unpin' : 'Pin'}
                                onClick={() =>
                                  onUpdateNote(n.id, { is_pinned: !n.is_pinned })
                                }
                                className={`rounded p-1 hover:bg-slate-100 ${
                                  n.is_pinned ? 'text-amber-600' : 'text-slate-400'
                                }`}
                              >
                                <Pin className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                title="Edit note"
                                onClick={() => {
                                  setEditingNoteId(n.id)
                                  setEditingBody(n.body)
                                }}
                                className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                title="Delete note"
                                onClick={() => onDeleteNote(n.id)}
                                className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>

                          {editingNoteId === n.id ? (
                            <div className="mt-2 space-y-2">
                              <textarea
                                rows={2}
                                value={editingBody}
                                onChange={(e) => setEditingBody(e.target.value)}
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingNoteId(null)}
                                  className="text-[11px] text-slate-500"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={!editingBody.trim()}
                                  onClick={async () => {
                                    await onUpdateNote(n.id, { body: editingBody.trim() })
                                    setEditingNoteId(null)
                                  }}
                                  className="rounded bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white disabled:opacity-40"
                                >
                                  Update
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-slate-700">
                              {n.body}
                            </p>
                          )}

                          <div className="mt-1.5 text-[10px] text-slate-400">
                            {formatDateTime(n.created_at)}
                            {n.edited_at ? ' · edited' : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
