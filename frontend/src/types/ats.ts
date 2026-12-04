export type StageType = 'APPLIED' | 'ACTIVE' | 'HIRED' | 'REJECTED' | 'WITHDRAWN'

export interface PipelineStage {
  id: string
  job_id: string
  name: string
  slug: string
  position: number
  stage_type: StageType
  is_terminal: boolean
  is_archived: boolean
  auto_email_template: string | null
  application_count?: number
}

export interface Job {
  id: string
  slug: string
  title: string
  department: string
  status: string
  description: string
  created_at: string
  application_count: number
  stages: PipelineStage[]
}

export interface Tag {
  id: string
  name: string
  slug: string
  color_hex: string
  usage_count?: number
}

export interface ApplicationSummary {
  id: string
  job_id: string
  job_title: string
  job_department: string
  applicant_id: string
  applicant_name: string
  applicant_email: string
  applicant_phone: string
  current_stage_id: string
  current_stage_name: string
  current_stage_slug: string
  current_stage_type: StageType
  is_terminal: boolean
  resume_file_id: string
  resume_filename: string
  has_cover_letter: boolean
  status: string
  version: number
  applied_at: string
  stage_entered_at: string
  archived_at: string | null
  tags: Tag[]
  note_count: number
  days_in_stage: number
  is_stale: boolean
  can_undo: boolean
}

export interface PipelineMetrics {
  total: number
  active: number
  offer: number
  hired: number
  rejected: number
}

export interface SearchApplicationsResponse {
  items: ApplicationSummary[]
  total: number
  limit: number
  offset: number
  metrics: PipelineMetrics
}

export interface StageTransition {
  id: string
  from_stage_id: string | null
  from_stage_name: string | null
  to_stage_id: string
  to_stage_name: string
  actor_name: string
  reason: string | null
  transitioned_at: string
}

export interface Note {
  id: string
  applicant_id: string
  application_id: string | null
  author_name: string
  body: string
  is_pinned: boolean
  edited_at: string | null
  created_at: string
}

export interface EmailLog {
  id: string
  application_id: string
  applicant_id: string
  applicant_name?: string
  job_title?: string
  transition_id: string | null
  recipient_email: string
  subject: string
  body_text: string
  template_key: string
  trigger_type: string
  delivery_status: string
  actor_name: string
  created_at: string
}

export interface OtherApplicationRef {
  id: string
  job_id: string
  job_title: string
  stage_name: string
  status: string
  applied_at: string
}

export interface ApplicationDetail {
  id: string
  status: string
  version: number
  source: string
  cover_letter: string | null
  has_cover_letter: boolean
  cover_letter_display: string
  applied_at: string
  stage_entered_at: string
  archived_at: string | null
  can_undo: boolean
  applicant: {
    id: string
    full_name: string
    email: string
    phone: string
    phone_e164: string
  }
  job: {
    id: string
    title: string
    department: string
    status: string
  }
  current_stage: PipelineStage
  job_stages: PipelineStage[]
  resume: {
    id: string
    original_filename: string
    mime_type: string
    size_bytes: number
  }
  tags: Tag[]
  notes: Note[]
  transitions: StageTransition[]
  email_logs: EmailLog[]
  other_applications: OtherApplicationRef[]
}
