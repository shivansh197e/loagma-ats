import { useState } from 'react'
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
  const [reason, setReason] = useState('')
  const [logEmail, setLogEmail] = useState(Boolean(targetStage.auto_email_template))

  const tpl = targetStage.auto_email_template
    ? EMAIL_TEMPLATE_PREVIEW[targetStage.auto_email_template]
    : undefined

  const canSubmit = !isSubmitting && (!requiresReason || reason.trim().length > 0)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Move Candidate Stage</h3>
            <p className="text-xs text-slate-500">
              {candidateName} · {jobTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-4">
          <div className="flex items-center justify-center gap-3 rounded-xl bg-slate-50 p-3">
            <span
              className={`rounded-full border px-2.5 py-1 text-xs font-medium ${stageBadgeClasses(
                currentStage.stage_type,
                currentStage.slug
              )}`}
            >
              {currentStage.name}
            </span>
            <ArrowRight className="h-4 w-4 text-slate-400" />
            <span
              className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${stageBadgeClasses(
                targetStage.stage_type,
                targetStage.slug
              )}`}
            >
              {targetStage.name}
            </span>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-medium text-slate-700">
              Transition Reason{' '}
              {requiresReason ? (
                <span className="text-rose-600">(Required)</span>
              ) : (
                <span className="text-slate-400">(Optional)</span>
              )}
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder={
                targetStage.stage_type === 'REJECTED'
                  ? 'e.g. Strong frontend skills, but role requires deep Python backend ownership.'
                  : 'Optional note recorded in the immutable audit timeline...'
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {tpl && (
            <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 space-y-2">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-indigo-950">
                <input
                  type="checkbox"
                  checked={logEmail}
                  onChange={(e) => setLogEmail(e.target.checked)}
                  className="rounded border-indigo-300 text-indigo-600 focus:ring-indigo-500"
                />
                <Mail className="h-3.5 w-3.5 text-indigo-600" />
                Log simulated email to Outbox on this transition
              </label>
              {logEmail && (
                <div className="pl-6 text-[11px] text-indigo-900/80 space-y-0.5">
                  <div className="font-semibold">
                    Subject: {tpl.subject.replace('{Job Title}', jobTitle)}
                  </div>
                  <div>{tpl.summary}</div>
                </div>
              )}
            </div>
          )}

          {errorMessage && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {errorMessage}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-100 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={!canSubmit}
            onClick={() => onConfirm(reason.trim(), logEmail)}
            className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {isSubmitting ? 'Saving...' : `Move to ${targetStage.name}`}
          </button>
        </div>
      </div>
    </div>
  )
}
