import type { StageType } from '../types/ats'

export function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diffMs / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hrs = Math.floor(mins / 60)
  if (hrs < 24) return `${hrs}h ago`
  const days = Math.floor(hrs / 24)
  if (days < 30) return `${days}d ago`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function stageBadgeClasses(stageType: StageType | string, slug?: string): string {
  if (stageType === 'HIRED') return 'bg-emerald-50 text-emerald-700 border-emerald-200'
  if (stageType === 'REJECTED' || stageType === 'WITHDRAWN') {
    return 'bg-rose-50 text-rose-700 border-rose-200'
  }
  if (slug?.includes('offer')) return 'bg-amber-50 text-amber-800 border-amber-200'
  if (stageType === 'APPLIED') return 'bg-slate-100 text-slate-700 border-slate-200'
  return 'bg-indigo-50 text-indigo-700 border-indigo-200'
}

export const EMAIL_TEMPLATE_PREVIEW: Record<string, { subject: string; summary: string }> = {
  applied_ack: {
    subject: 'Application received for {Job Title} at Loagma',
    summary: 'Confirms receipt of candidate application.',
  },
  take_home_invite: {
    subject: 'Next step for {Job Title}: Take-Home Assessment — Loagma',
    summary: 'Invites candidate to complete the practical take-home task.',
  },
  offer_extended: {
    subject: 'Offer from Loagma — {Job Title}',
    summary: 'Notifies candidate of the formal offer.',
  },
  rejection_notice: {
    subject: 'Update on your {Job Title} application at Loagma',
    summary: 'Polite closing update informing candidate we are not moving forward.',
  },
}
