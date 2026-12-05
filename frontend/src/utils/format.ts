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
  if (stageType === 'HIRED') return 'bg-[#e6f7f3] text-[#0d6e5b] border-[#17a589]/40'
  if (stageType === 'REJECTED' || stageType === 'WITHDRAWN') {
    return 'bg-[#fdecec] text-[#9b2c20] border-[#c0392b]/35'
  }
  if (slug?.includes('offer')) return 'bg-[#fdf4d6] text-[#6b4a00] border-[#eaba32]/60'
  if (stageType === 'APPLIED') return 'bg-[#f2efe4] text-[#4d462e] border-[#d7cb75]/60'
  return 'bg-[#fbeae5] text-[#702003] border-[#702003]/25'
}

export function stageDotColor(stageType: StageType | string, slug?: string): string {
  if (stageType === 'HIRED') return '#17a589'
  if (stageType === 'REJECTED' || stageType === 'WITHDRAWN') return '#c0392b'
  if (slug?.includes('offer')) return '#b8860b'
  if (stageType === 'APPLIED') return '#8a8372'
  return '#702003'
}

export function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase()
  return (parts[0].charAt(0) + parts[parts.length - 1].charAt(0)).toUpperCase()
}

const AVATAR_PALETTES = [
  'bg-[#fbeae5] text-[#702003]',
  'bg-[#fdf4d6] text-[#6b4a00]',
  'bg-[#f4f0d8] text-[#4d462e]',
  'bg-[#e6f7f3] text-[#0d6e5b]',
  'bg-[#f2efe4] text-[#5c5648]',
]

export function getAvatarClasses(seed: string): string {
  let hash = 0
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) | 0
  }
  return AVATAR_PALETTES[Math.abs(hash) % AVATAR_PALETTES.length]
}

export const LOAGMA_TAG_COLORS: string[] = [
  '#702003',
  '#b8860b',
  '#17a589',
  '#c0392b',
  '#b45309',
  '#4d462e',
  '#6b4a00',
  '#5c5648',
]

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
