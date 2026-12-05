import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Layers,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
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
  LOAGMA_TAG_COLORS,
  stageBadgeClasses,
} from '../utils/format'

interface ApplicationDetailDrawerProps {
  detail: ApplicationDetail | undefined
  isLoading: boolean
  isError?: boolean
  disableEscape?: boolean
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

export function ApplicationDetailDrawer({
  detail,
  isLoading,
  isError,
  disableEscape = false,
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
  const [rightTab, setRightTab] = useState<'timeline' | 'notes' | 'email'>('timeline')
  const [coverOpen, setCoverOpen] = useState(true)
  const [showNewTag, setShowNewTag] = useState(false)
  const [newTagName, setNewTagName] = useState('')
  const [newTagColor, setNewTagColor] = useState(LOAGMA_TAG_COLORS[0])
  const [creatingTag, setCreatingTag] = useState(false)

  const [noteBody, setNoteBody] = useState('')
  const [noteApplicantWide, setNoteApplicantWide] = useState(false)
  const [notePinned, setNotePinned] = useState(false)
  const [noteScopeFilter, setNoteScopeFilter] = useState<'all' | 'app' | 'applicant'>('all')
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null)
  const [editingBody, setEditingBody] = useState('')

  const [emailSubject, setEmailSubject] = useState('')
  const [emailBody, setEmailBody] = useState('')
  const [sendingEmail, setSendingEmail] = useState(false)

  const [copiedField, setCopiedField] = useState<'email' | 'phone' | null>(null)
  const copyTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current)
      }
    }
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !disableEscape) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [disableEscape, onClose])

  async function handleCopy(field: 'email' | 'phone', value: string) {
    try {
      await navigator.clipboard?.writeText(value)
    } catch {
      // Clipboard API may be unavailable in restricted contexts; ignore silently
    }
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current)
    }
    setCopiedField(field)
    copyTimerRef.current = window.setTimeout(() => {
      setCopiedField(null)
      copyTimerRef.current = null
    }, 1600)
  }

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

  const filteredNotes = useMemo(() => {
    const notes = detail?.notes ?? []
    if (noteScopeFilter === 'app') return notes.filter((n) => n.application_id !== null)
    if (noteScopeFilter === 'applicant') return notes.filter((n) => n.application_id === null)
    return notes
  }, [detail?.notes, noteScopeFilter])

  const manualEmails = useMemo(
    () => (detail?.email_logs ?? []).filter((em) => em.trigger_type === 'MANUAL'),
    [detail?.email_logs]
  )

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose()
        }
      }}
      className="fixed inset-0 z-40 flex justify-end bg-[#1a1611]/45 backdrop-blur-[2px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={
          detail
            ? `Application dossier for ${detail.applicant.full_name}`
            : 'Candidate application dossier'
        }
        className="flex h-full w-full max-w-[1180px] flex-col bg-white shadow-loagma-drawer lg:w-[72vw] lg:min-w-[860px]"
      >
        {/* Top Drawer Header */}
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#e8e4d4] bg-[radial-gradient(ellipse_at_top_right,_rgba(234,186,50,0.16),_#faf7ec_55%,_#ffffff_100%)] px-6 py-4">
          {isError ? (
            <div className="flex w-full items-center justify-between gap-4">
              <div className="rounded-[10px] border border-[#c0392b]/35 bg-[#fdecec] px-3.5 py-2 text-xs font-medium text-[#9b2c20]">
                Application not found or failed to load.
              </div>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e8e4d4] bg-white px-3 py-1.5 text-xs font-semibold text-[#1a1611] hover:bg-[#faf7ec]"
              >
                <X className="h-3.5 w-3.5" />
                Close
              </button>
            </div>
          ) : isLoading || !detail ? (
            <div className="flex w-full items-center justify-between gap-4">
              <div className="space-y-2">
                <div className="loagma-shimmer h-6 w-52 rounded-[8px]" />
                <div className="loagma-shimmer h-3.5 w-80 rounded-[6px]" />
              </div>
              <button
                type="button"
                aria-label="Close dossier"
                onClick={onClose}
                className="rounded-[8px] p-1.5 text-[#5c5648] hover:bg-[#f2efe4] hover:text-[#1a1611]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="font-serif text-xl font-semibold leading-tight text-[#702003] sm:text-2xl">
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
                    <span className="rounded-full border border-[#e8e4d4] bg-[#f2efe4] px-2.5 py-0.5 text-[11px] font-medium text-[#5c5648]">
                      Archived
                    </span>
                  )}
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[#5c5648]">
                  <span className="font-semibold text-[#1a1611]">{detail.job.title}</span>
                  <span aria-hidden="true" className="text-[#8a8372]">
                    ·
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopy('email', detail.applicant.email)}
                    title="Copy email address"
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                      copiedField === 'email'
                        ? 'border-[#17a589]/40 bg-[#e6f7f3] text-[#0d6e5b]'
                        : 'border-[#e8e4d4] bg-white/85 text-[#1a1611] hover:border-[#d7cb75] hover:bg-[#faf7ec]'
                    }`}
                  >
                    {copiedField === 'email' ? (
                      <>
                        <Check className="h-3 w-3 text-[#17a589]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Mail className="h-3 w-3 text-[#702003]" />
                        {detail.applicant.email}
                        <Copy className="h-2.5 w-2.5 text-[#8a8372]" />
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleCopy('phone', detail.applicant.phone)}
                    title="Copy phone number"
                    className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tabular-nums transition-colors ${
                      copiedField === 'phone'
                        ? 'border-[#17a589]/40 bg-[#e6f7f3] text-[#0d6e5b]'
                        : 'border-[#e8e4d4] bg-white/85 text-[#1a1611] hover:border-[#d7cb75] hover:bg-[#faf7ec]'
                    }`}
                  >
                    {copiedField === 'phone' ? (
                      <>
                        <Check className="h-3 w-3 text-[#17a589]" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Phone className="h-3 w-3 text-[#702003]" />
                        {detail.applicant.phone}
                        <Copy className="h-2.5 w-2.5 text-[#8a8372]" />
                      </>
                    )}
                  </button>

                  <span aria-hidden="true" className="text-[#8a8372]">
                    ·
                  </span>
                  <span className="tabular-nums text-[#6e6859]">
                    Applied {formatDateTime(detail.applied_at)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <select
                    aria-label="Move application to stage"
                    value=""
                    onChange={(e) => {
                      const target = detail.job_stages.find((s) => s.id === e.target.value)
                      if (target) onRequestStageMove(target)
                    }}
                    className="appearance-none rounded-[8px] border border-[#702003]/30 bg-[#fbeae5]/70 py-1.5 pl-3 pr-7 text-xs font-semibold text-[#702003] transition-colors hover:bg-[#fbeae5] focus:outline-none"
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
                  <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#702003]" />
                </div>

                <button
                  type="button"
                  disabled={!detail.can_undo || isUndoing}
                  onClick={onUndoMove}
                  title={
                    detail.can_undo
                      ? 'Undo last stage move'
                      : 'No recent move in session to undo'
                  }
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e8e4d4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1a1611] transition-colors hover:bg-[#faf7ec] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Undo
                </button>

                <button
                  type="button"
                  onClick={() => onToggleArchive(!detail.archived_at)}
                  className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#e8e4d4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1a1611] transition-colors hover:bg-[#faf7ec]"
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
                  aria-label="Close dossier"
                  onClick={onClose}
                  className="rounded-[8px] p-1.5 text-[#5c5648] transition-colors hover:bg-[#f2efe4] hover:text-[#1a1611]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </>
          )}
        </div>

        {/* Loading Skeleton Body */}
        {isLoading && !detail && !isError && (
          <div className="flex flex-1 min-h-0 flex-col divide-y divide-[#e8e4d4] lg:flex-row lg:divide-x lg:divide-y-0">
            <div className="flex flex-1 flex-col gap-4 bg-[#fafaf7] p-5 lg:w-[60%]">
              <div className="loagma-shimmer h-20 rounded-[14px]" />
              <div className="loagma-shimmer flex-1 min-h-[360px] rounded-[14px]" />
            </div>
            <div className="flex flex-col gap-4 bg-white p-5 lg:w-[40%]">
              <div className="loagma-shimmer h-24 rounded-[14px]" />
              <div className="loagma-shimmer h-10 rounded-[8px]" />
              <div className="loagma-shimmer h-28 rounded-[14px]" />
              <div className="loagma-shimmer h-28 rounded-[14px]" />
            </div>
          </div>
        )}

        {/* Body: 2-Pane Split (60% Left Artifact / 40% Right Workflow) */}
        {detail && !isLoading && !isError && (
          <div className="flex flex-1 min-h-0 flex-col overflow-y-auto divide-y divide-[#e8e4d4] lg:flex-row lg:overflow-hidden lg:divide-x lg:divide-y-0">
            {/* 60% Left Artifact Pane */}
            <div className="flex flex-none flex-col space-y-4 bg-[#fafaf7] p-5 lg:w-[60%] lg:min-h-0 lg:overflow-y-auto">
              {detail.other_applications.length > 0 && (
                <div className="rounded-[14px] border border-[#d7cb75] bg-[#f4f0d8] p-3.5 text-[#4d462e]">
                  <div className="flex items-center gap-1.5 text-xs font-semibold">
                    <Layers className="h-3.5 w-3.5 text-[#702003]" />
                    Other Applications ({detail.other_applications.length})
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {detail.other_applications.map((other) => (
                      <button
                        key={other.id}
                        type="button"
                        onClick={() => onSelectApplication(other.id)}
                        className="inline-flex items-center gap-1.5 rounded-[8px] border border-[#d7cb75] bg-white px-2.5 py-1 text-xs font-medium text-[#702003] shadow-loagma-sm transition-colors hover:bg-[#faf7ec]"
                      >
                        <span>{other.job_title}</span>
                        <span className="rounded-full bg-[#f4f0d8] px-2 py-0.5 text-[10px] font-semibold text-[#4d462e]">
                          {other.stage_name}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Cover Letter */}
              <div className="rounded-[14px] border border-[#e8e4d4] bg-[#faf7ec] shadow-loagma-sm">
                <button
                  type="button"
                  aria-expanded={coverOpen}
                  onClick={() => setCoverOpen((o) => !o)}
                  className="flex w-full items-center justify-between px-4 py-2.5 text-left"
                >
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-[#1a1611]">
                    <FileText className="h-3.5 w-3.5 text-[#702003]" />
                    Cover Letter
                  </span>
                  {coverOpen ? (
                    <ChevronDown className="h-4 w-4 text-[#6e6859]" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-[#6e6859]" />
                  )}
                </button>
                {coverOpen && (
                  <div className="border-t border-[#e8e4d4] px-4 py-3 font-serif text-[14px] leading-relaxed text-[#1a1611]">
                    {detail.has_cover_letter ? (
                      <p className="whitespace-pre-wrap">{detail.cover_letter_display}</p>
                    ) : (
                      <p className="italic text-[#6e6859]">{detail.cover_letter_display}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Inline PDF Resume Viewer */}
              <div className="flex flex-1 min-h-[420px] flex-col overflow-hidden rounded-[14px] border border-[#e8e4d4] bg-white shadow-loagma-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#e8e4d4] bg-[#faf7ec]/70 px-4 py-2.5">
                  <div className="min-w-0">
                    <span className="block truncate text-xs font-semibold text-[#1a1611]">
                      {detail.resume.original_filename}
                    </span>
                    <span className="text-[11px] tabular-nums text-[#6e6859]">
                      PDF · {formatFileSize(detail.resume.size_bytes)}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <a
                      href={getResumeUrl(detail.resume.id, 'inline')}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-[8px] border border-[#e8e4d4] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1a1611] transition-colors hover:bg-[#faf7ec]"
                    >
                      <ExternalLink className="h-3 w-3" />
                      Open in New Tab
                    </a>
                    <a
                      href={getResumeUrl(detail.resume.id, 'attachment')}
                      className="inline-flex items-center gap-1 rounded-[8px] bg-[#702003] px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#541702]"
                    >
                      <Download className="h-3 w-3" />
                      Download
                    </a>
                  </div>
                </div>
                <iframe
                  title={`Resume for ${detail.applicant.full_name}`}
                  src={getResumeUrl(detail.resume.id, 'inline')}
                  className="h-full min-h-[440px] w-full flex-1 bg-[#f2efe4]"
                />
              </div>
            </div>

            {/* 40% Right Workflow Pane */}
            <div className="flex w-full shrink-0 flex-col bg-white lg:w-[40%] lg:min-h-0">
              {/* Pinned Tag Manager */}
              <div className="space-y-2.5 border-b border-[#e8e4d4] p-4">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1a1611]">
                    <TagIcon className="h-3.5 w-3.5 text-[#702003]" />
                    Tags
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewTag((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#702003] hover:text-[#541702]"
                  >
                    <Plus className="h-3 w-3" />
                    New Tag
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {detail.tags.map((tag) => (
                    <span
                      key={tag.id}
                      className="inline-flex items-center gap-1 rounded-full border border-[#e8e4d4] bg-[#faf7ec] px-2.5 py-0.5 text-[11px] font-medium text-[#1a1611]"
                    >
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{ backgroundColor: tag.color_hex }}
                      />
                      {tag.name}
                      <button
                        type="button"
                        aria-label={`Remove tag ${tag.name}`}
                        onClick={() => onDetachTag(tag.id)}
                        className="ml-0.5 text-[#8a8372] transition-colors hover:text-[#c0392b]"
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
                    className="rounded-full border border-dashed border-[#d7cb75] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#5c5648] transition-colors hover:border-[#702003] focus:outline-none"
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
                  <div className="space-y-2 rounded-[10px] border border-[#e8e4d4] bg-[#faf7ec] p-2.5">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newTagName}
                        onChange={(e) => setNewTagName(e.target.value)}
                        placeholder="Tag name..."
                        className="flex-1 rounded-[8px] border border-[#e8e4d4] bg-white px-2.5 py-1 text-xs text-[#1a1611] placeholder:text-[#8a8372] focus:border-[#eaba32] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={!newTagName.trim() || creatingTag}
                        onClick={async () => {
                          if (!newTagName.trim()) return
                          setCreatingTag(true)
                          try {
                            const created = await onCreateTag(newTagName.trim(), newTagColor)
                            onAttachTag(created.id)
                            setNewTagName('')
                            setShowNewTag(false)
                          } finally {
                            setCreatingTag(false)
                          }
                        }}
                        className="rounded-[8px] bg-[#702003] px-3 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-[#541702] disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        Add
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] font-medium text-[#6e6859]">Color:</span>
                      {LOAGMA_TAG_COLORS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          aria-label={`Select tag color ${c}`}
                          aria-pressed={newTagColor === c}
                          onClick={() => setNewTagColor(c)}
                          className={`h-4 w-4 rounded-full transition-transform ${
                            newTagColor === c
                              ? 'scale-110 ring-2 ring-[#702003] ring-offset-1'
                              : 'hover:scale-105'
                          }`}
                          style={{ backgroundColor: c }}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Right Workflow Tabs */}
              <div
                role="tablist"
                aria-label="Candidate workflow tabs"
                className="flex border-b border-[#e8e4d4] px-4"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === 'timeline'}
                  onClick={() => setRightTab('timeline')}
                  className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors ${
                    rightTab === 'timeline'
                      ? 'border-[#702003] text-[#702003]'
                      : 'border-transparent text-[#6e6859] hover:text-[#1a1611]'
                  }`}
                >
                  <Clock className="h-3.5 w-3.5" />
                  Audit Timeline
                  <span className="tabular-nums">
                    ({detail.transitions.length + detail.email_logs.length})
                  </span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === 'notes'}
                  onClick={() => setRightTab('notes')}
                  className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors ${
                    rightTab === 'notes'
                      ? 'border-[#702003] text-[#702003]'
                      : 'border-transparent text-[#6e6859] hover:text-[#1a1611]'
                  }`}
                >
                  <MessageSquare className="h-3.5 w-3.5" />
                  Internal Notes
                  <span className="tabular-nums">({detail.notes.length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={rightTab === 'email'}
                  onClick={() => setRightTab('email')}
                  className={`inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-semibold transition-colors ${
                    rightTab === 'email'
                      ? 'border-[#702003] text-[#702003]'
                      : 'border-transparent text-[#6e6859] hover:text-[#1a1611]'
                  }`}
                >
                  <Mail className="h-3.5 w-3.5" />
                  Send Email
                </button>
              </div>

              {/* Right Tab Body */}
              <div className="flex-1 overflow-y-auto p-4">
                {rightTab === 'timeline' ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6e6859]">
                        Chronological Audit &amp; Outbox
                      </span>
                      <button
                        type="button"
                        onClick={() => setRightTab('email')}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#702003] hover:text-[#541702]"
                      >
                        <Mail className="h-3 w-3" />
                        Send Email
                      </button>
                    </div>

                    {detail.transitions.map((tr) => {
                      const linkedEmails = emailsByTransitionId.get(tr.id) ?? []
                      return (
                        <div
                          key={tr.id}
                          className="rounded-[12px] border border-[#e8e4d4] bg-[#faf7ec] p-3 text-xs"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-[#1a1611]">
                              {tr.from_stage_name
                                ? `${tr.from_stage_name} → ${tr.to_stage_name}`
                                : `Entered ${tr.to_stage_name}`}
                            </span>
                            <span className="text-[10px] tabular-nums text-[#6e6859]">
                              {formatDateTime(tr.transitioned_at)}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#5c5648]">
                            By {tr.actor_name}
                          </div>
                          {tr.reason && (
                            <div className="mt-2 rounded-[8px] border border-[#e8e4d4] bg-white px-2.5 py-1.5 text-[11px] text-[#1a1611]">
                              {tr.reason}
                            </div>
                          )}
                          {linkedEmails.map((em) => (
                            <div
                              key={em.id}
                              className="mt-2 rounded-[8px] border border-[#17a589]/35 bg-[#e6f7f3] p-2 text-[11px] text-[#0d6e5b]"
                            >
                              <div className="flex items-center gap-1.5 font-semibold">
                                <Mail className="h-3 w-3 shrink-0 text-[#17a589]" />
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
                        className="rounded-[12px] border border-[#17a589]/35 bg-[#e6f7f3]/70 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0d6e5b]">
                            <Mail className="h-3.5 w-3.5 shrink-0 text-[#17a589]" />
                            {em.subject}
                          </span>
                          <span className="text-[10px] tabular-nums text-[#6e6859]">
                            {formatDateTime(em.created_at)}
                          </span>
                        </div>
                        <p className="mt-1.5 whitespace-pre-wrap font-serif text-[12px] leading-relaxed text-[#1a1611]">
                          {em.body_text}
                        </p>
                      </div>
                    ))}
                  </div>
                ) : rightTab === 'notes' ? (
                  <div className="space-y-4">
                    <div className="space-y-2.5 rounded-[12px] border border-[#e8e4d4] bg-[#faf7ec] p-3">
                      <textarea
                        rows={3}
                        value={noteBody}
                        onChange={(e) => setNoteBody(e.target.value)}
                        placeholder="Add internal review note..."
                        className="w-full rounded-[8px] border border-[#e8e4d4] bg-white px-3 py-2 text-xs text-[#1a1611] placeholder:text-[#8a8372] focus:border-[#eaba32] focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-[11px]">
                          <div
                            role="group"
                            aria-label="Note visibility scope"
                            className="inline-flex rounded-[8px] border border-[#e8e4d4] bg-[#f2efe4] p-0.5"
                          >
                            <button
                              type="button"
                              aria-pressed={!noteApplicantWide}
                              onClick={() => setNoteApplicantWide(false)}
                              className={`rounded-[6px] px-2 py-0.5 font-semibold transition-colors ${
                                !noteApplicantWide
                                  ? 'bg-white text-[#702003] shadow-loagma-sm'
                                  : 'text-[#5c5648] hover:text-[#1a1611]'
                              }`}
                            >
                              This App
                            </button>
                            <button
                              type="button"
                              aria-pressed={noteApplicantWide}
                              onClick={() => setNoteApplicantWide(true)}
                              className={`rounded-[6px] px-2 py-0.5 font-semibold transition-colors ${
                                noteApplicantWide
                                  ? 'bg-white text-[#702003] shadow-loagma-sm'
                                  : 'text-[#5c5648] hover:text-[#1a1611]'
                              }`}
                            >
                              All Apps
                            </button>
                          </div>

                          <label className="inline-flex cursor-pointer items-center gap-1 rounded-[8px] border border-[#e8e4d4] bg-white px-2 py-1 font-medium text-[#5c5648] hover:text-[#1a1611]">
                            <input
                              type="checkbox"
                              checked={notePinned}
                              onChange={(e) => setNotePinned(e.target.checked)}
                              className="rounded border-[#d7cb75] text-[#702003] focus:ring-[#eaba32]"
                            />
                            Pin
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
                          className="rounded-[8px] bg-[#702003] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#541702] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          Save Note
                        </button>
                      </div>
                    </div>

                    {detail.notes.length > 0 && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6e6859]">
                          Notes
                        </span>
                        <div className="inline-flex rounded-[8px] border border-[#e8e4d4] bg-[#f2efe4] p-0.5 text-[11px]">
                          {(
                            [
                              { key: 'all', label: 'All' },
                              { key: 'app', label: 'This App' },
                              { key: 'applicant', label: 'All Apps' },
                            ] as const
                          ).map((item) => (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => setNoteScopeFilter(item.key)}
                              className={`rounded-[6px] px-2 py-0.5 font-semibold transition-colors ${
                                noteScopeFilter === item.key
                                  ? 'bg-white text-[#702003] shadow-loagma-sm'
                                  : 'text-[#5c5648] hover:text-[#1a1611]'
                              }`}
                            >
                              {item.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="space-y-2.5">
                      {filteredNotes.length === 0 && (
                        <p className="py-6 text-center text-xs text-[#6e6859]">
                          {detail.notes.length === 0
                            ? 'No internal notes yet.'
                            : 'No notes match this scope filter.'}
                        </p>
                      )}
                      {filteredNotes.map((n) => (
                        <div
                          key={n.id}
                          className={`rounded-[12px] border p-3 text-xs ${
                            n.is_pinned
                              ? 'border-[#eaba32] bg-[#fdf4d6]/70'
                              : 'border-[#e8e4d4] bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-semibold text-[#1a1611]">
                                {n.author_name}
                              </span>
                              {n.application_id === null && (
                                <span className="rounded-full border border-[#d7cb75]/60 bg-[#f4f0d8] px-2 py-0.5 text-[10px] font-semibold text-[#4d462e]">
                                  All Apps
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                aria-label={n.is_pinned ? 'Unpin note' : 'Pin note'}
                                title={n.is_pinned ? 'Unpin' : 'Pin'}
                                onClick={() =>
                                  onUpdateNote(n.id, { is_pinned: !n.is_pinned })
                                }
                                className={`rounded-[6px] p-1 transition-colors hover:bg-[#f2efe4] ${
                                  n.is_pinned ? 'text-[#6b4a00]' : 'text-[#8a8372]'
                                }`}
                              >
                                <Pin className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                aria-label="Edit note"
                                title="Edit note"
                                onClick={() => {
                                  setEditingNoteId(n.id)
                                  setEditingBody(n.body)
                                }}
                                className="rounded-[6px] p-1 text-[#8a8372] transition-colors hover:bg-[#f2efe4] hover:text-[#1a1611]"
                              >
                                <Pencil className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                aria-label="Delete note"
                                title="Delete note"
                                onClick={() => onDeleteNote(n.id)}
                                className="rounded-[6px] p-1 text-[#8a8372] transition-colors hover:bg-[#fdecec] hover:text-[#c0392b]"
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
                                className="w-full rounded-[8px] border border-[#e8e4d4] bg-white px-2.5 py-1.5 text-xs text-[#1a1611] focus:border-[#eaba32] focus:outline-none"
                              />
                              <div className="flex justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingNoteId(null)}
                                  className="text-[11px] font-medium text-[#6e6859] hover:text-[#1a1611]"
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
                                  className="rounded-[8px] bg-[#702003] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#541702] disabled:opacity-40"
                                >
                                  Update
                                </button>
                              </div>
                            </div>
                          ) : (
                            <p className="mt-1.5 whitespace-pre-wrap leading-relaxed text-[#1a1611]">
                              {n.body}
                            </p>
                          )}

                          <div className="mt-1.5 text-[10px] tabular-nums text-[#6e6859]">
                            {formatDateTime(n.created_at)}
                            {n.edited_at ? ' · edited' : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="space-y-3 rounded-[12px] border border-[#e8e4d4] bg-[#faf7ec] p-3.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        <span className="font-semibold text-[#5c5648]">To:</span>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#d7cb75] bg-white px-2.5 py-0.5 text-[11px] font-medium text-[#1a1611]">
                          {detail.applicant.full_name} &lt;{detail.applicant.email}&gt;
                        </span>
                      </div>

                      <div>
                        <label
                          htmlFor="drawer-email-subject"
                          className="mb-1 block text-[11px] font-semibold text-[#5c5648]"
                        >
                          Subject
                        </label>
                        <input
                          id="drawer-email-subject"
                          type="text"
                          value={emailSubject}
                          onChange={(e) => setEmailSubject(e.target.value)}
                          placeholder={`Next steps for ${detail.job.title} at Loagma`}
                          className="w-full rounded-[8px] border border-[#e8e4d4] bg-white px-3 py-1.5 text-xs text-[#1a1611] placeholder:text-[#8a8372] focus:border-[#eaba32] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="drawer-email-body"
                          className="mb-1 block text-[11px] font-semibold text-[#5c5648]"
                        >
                          Message Body
                        </label>
                        <textarea
                          id="drawer-email-body"
                          rows={5}
                          value={emailBody}
                          onChange={(e) => setEmailBody(e.target.value)}
                          placeholder="Write candidate message to log in the Simulated Outbox..."
                          className="w-full rounded-[8px] border border-[#e8e4d4] bg-white px-3 py-2 font-serif text-[13px] leading-relaxed text-[#1a1611] placeholder:font-sans placeholder:text-xs placeholder:text-[#8a8372] focus:border-[#eaba32] focus:outline-none"
                        />
                      </div>

                      <div className="flex justify-end">
                        <button
                          type="button"
                          disabled={
                            sendingEmail || !emailSubject.trim() || !emailBody.trim()
                          }
                          onClick={async () => {
                            if (!emailSubject.trim() || !emailBody.trim()) return
                            setSendingEmail(true)
                            try {
                              await onSendManualEmail({
                                subject: emailSubject.trim(),
                                body_text: emailBody.trim(),
                              })
                              setEmailSubject('')
                              setEmailBody('')
                            } finally {
                              setSendingEmail(false)
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#702003] px-3.5 py-1.5 text-xs font-semibold text-white shadow-loagma-sm transition-colors hover:bg-[#541702] disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          <Send className="h-3.5 w-3.5" />
                          {sendingEmail ? 'Logging...' : 'Log Simulated Email'}
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2.5">
                      <span className="block text-[11px] font-semibold uppercase tracking-wider text-[#6e6859]">
                        Recent Manual Correspondence ({manualEmails.length})
                      </span>
                      {manualEmails.length === 0 ? (
                        <p className="py-4 text-center text-xs text-[#6e6859]">
                          No manual emails logged for this application yet.
                        </p>
                      ) : (
                        manualEmails.map((em) => (
                          <div
                            key={em.id}
                            className="rounded-[12px] border border-[#e8e4d4] bg-white p-3 text-xs"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-[#702003]">
                                {em.subject}
                              </span>
                              <span className="text-[10px] tabular-nums text-[#6e6859]">
                                {formatDateTime(em.created_at)}
                              </span>
                            </div>
                            <p className="mt-1.5 whitespace-pre-wrap font-serif text-[13px] leading-relaxed text-[#1a1611]">
                              {em.body_text}
                            </p>
                          </div>
                        ))
                      )}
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
