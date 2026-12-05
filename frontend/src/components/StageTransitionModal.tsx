import { useEffect, useState } from 'react'
import { ArrowRight, Mail, X } from 'lucide-react'
import type { PipelineStage } from '../types/ats'
import { EMAIL_TEMPLATE_PREVIEW, stageBadgeClasses } from '../utils/format'

interface StageTransitionModalProps {
  candidateName: string
  jobTitle: string
  currentStage: PipelineStage
  targetStage: PipelineStage
  isSubmitting: boolean
  errorMessage: string | null
  onConfirm: (reason: string, logSimulatedEmail: boolean) => void
  onClose: () => void
}

export function StageTransitionModal({
  candidateName,
  jobTitle,
  currentStage,
  targetStage,
  isSubmitting,
  errorMessage,
  onConfirm,
  onClose,
}: StageTransitionModalProps) {
  const requiresReason =
    targetStage.stage_type === 'REJECTED' || currentStage.is_terminal
  const isReject = targetStage.stage_type === 'REJECTED'
  const [reason, setReason] = useState('')
  const [logEmail, setLogEmail] = useState(Boolean(targetStage.auto_email_template))

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [isSubmitting, onClose])

  const tpl = targetStage.auto_email_template
    ? EMAIL_TEMPLATE_PREVIEW[targetStage.auto_email_template]
    : undefined

  const canSubmit = !isSubmitting && (!requiresReason || reason.trim().length > 0)

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) {
          onClose()
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#1a1611]/50 p-4 backdrop-blur-[2px]"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="stage-transition-title"
        className="w-full max-w-[540px] overflow-hidden rounded-[14px] border border-[#e8e4d4] bg-white shadow-loagma-modal"
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#e8e4d4] bg-[radial-gradient(ellipse_at_top_right,_rgba(234,186,50,0.14),_#faf7ec_55%,_#ffffff_100%)] px-5 py-4">
          <div>
            <h3
              id="stage-transition-title"
              className="font-serif text-lg font-semibold text-[#702003]"
            >
              Move Candidate Stage
            </h3>
            <p className="mt-0.5 text-xs text-[#6e6859]">
              <span className="font-medium text-[#1a1611]">{candidateName}</span> · {jobTitle}
            </p>
          </div>
          <button
            type="button"
            aria-label="Close stage transition dialog"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-[8px] p-1.5 text-[#5c5648] transition-colors hover:bg-[#f2efe4] hover:text-[#1a1611] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="flex flex-wrap items-center justify-center gap-3 rounded-[10px] border border-[#e8e4d4] bg-[#faf7ec] px-4 py-3">
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium ${stageBadgeClasses(
                currentStage.stage_type,
                currentStage.slug
              )}`}
            >
              {currentStage.name}
            </span>
            <ArrowRight className="h-4 w-4 text-[#8a8372]" aria-hidden="true" />
            <span
              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${stageBadgeClasses(
                targetStage.stage_type,
                targetStage.slug
              )}`}
            >
              {targetStage.name}
            </span>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="stage-transition-reason"
                className="text-xs font-semibold text-[#1a1611]"
              >
                Transition Reason
              </label>
              {requiresReason ? (
                <span className="rounded-full border border-[#c0392b]/30 bg-[#fdecec] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#9b2c20]">
                  Required
                </span>
              ) : (
                <span className="text-[11px] text-[#6e6859]">Optional</span>
              )}
            </div>
            <textarea
              id="stage-transition-reason"
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                isReject
                  ? 'e.g. Strong frontend skills, but role requires deep Python backend ownership.'
                  : 'Optional note recorded in the immutable audit timeline...'
              }
              className="w-full rounded-[8px] border border-[#e8e4d4] bg-[#fafaf7] px-3 py-2 text-xs text-[#1a1611] placeholder:text-[#8a8372] focus:border-[#eaba32] focus:bg-white focus:outline-none"
            />
          </div>

          {tpl && (
            <div className="space-y-2.5 rounded-[12px] border border-[#e8e4d4] bg-[#faf7ec] p-3.5">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#1a1611]">
                <input
                  type="checkbox"
                  checked={logEmail}
                  onChange={(e) => setLogEmail(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-[#d7cb75] text-[#702003] focus:ring-[#eaba32]"
                />
                <Mail className="h-3.5 w-3.5 text-[#702003]" />
                Log simulated email to Outbox on this transition
              </label>
              {logEmail && (
                <div className="rounded-[8px] border border-[#e8e4d4] bg-white px-3 py-2.5 text-xs">
                  <div className="font-semibold text-[#702003]">
                    Subject: {tpl.subject.replace('{Job Title}', jobTitle)}
                  </div>
                  <p className="mt-1 font-serif text-[13px] leading-relaxed text-[#5c5648]">
                    {tpl.summary}
                  </p>
                </div>
              )}
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className="rounded-[8px] border border-[#c0392b]/35 bg-[#fdecec] px-3 py-2 text-xs font-medium text-[#9b2c20]"
            >
              {errorMessage}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#e8e4d4] bg-[#fafaf7] px-5 py-3.5">
          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="rounded-[8px] border border-[#e8e4d4] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1a1611] transition-colors hover:bg-[#faf7ec] disabled:cursor-not-allowed disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => onConfirm(reason.trim(), logEmail)}
            className={`rounded-[8px] px-4 py-1.5 text-xs font-semibold shadow-loagma-sm transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
              isReject
                ? 'bg-[#c0392b] text-white hover:bg-[#a32e22]'
                : 'bg-[#eaba32] text-[#1a1611] hover:bg-[#d9a81f]'
            }`}
          >
            {isSubmitting ? 'Saving...' : `Move to ${targetStage.name}`}
          </button>
        </div>
      </div>
    </div>
  )
}
