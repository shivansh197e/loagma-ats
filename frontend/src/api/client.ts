import type {
  ApplicationDetail,
  EmailLog,
  Job,
  SearchApplicationsResponse,
  Tag,
} from '../types/ats'

const API_BASE = '/api/v1'

export class ApiError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...init?.headers,
    },
  })
  if (res.status === 204) {
    return undefined as T
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    const code = data?.error?.code ?? 'HTTP_ERROR'
    let msg = `Request failed (${res.status})`
    if (typeof data?.error?.message === 'string') {
      msg = data.error.message
    } else if (typeof data?.detail === 'string') {
      msg = data.detail
    } else if (Array.isArray(data?.detail)) {
      const parts = data.detail
        .map((err: { loc?: unknown[]; msg?: string }) => {
          const field = Array.isArray(err.loc) ? err.loc.slice(1).join('.') : ''
          return field ? `${field}: ${err.msg ?? 'invalid'}` : (err.msg ?? '')
        })
        .filter(Boolean)
      if (parts.length > 0) msg = parts.join('; ')
    }
    throw new ApiError(res.status, code, msg)
  }
  return data as T
}

export interface SearchFilters {
  q?: string
  job_id?: string
  stage_id?: string
  status?: string
  tags?: string[]
  tag_mode?: 'AND' | 'OR'
  include_archived?: boolean
  sort?: string
  order?: 'asc' | 'desc'
  limit?: number
  offset?: number
}

export async function fetchJobs(): Promise<Job[]> {
  const data = await apiFetch<{ items: Job[] }>('/jobs')
  return data.items
}

export async function fetchApplications(
  filters: SearchFilters
): Promise<SearchApplicationsResponse> {
  const params = new URLSearchParams()
  if (filters.q) params.set('q', filters.q)
  if (filters.job_id) params.set('job_id', filters.job_id)
  if (filters.stage_id) params.set('stage_id', filters.stage_id)
  if (filters.status) params.set('status', filters.status)
  if (filters.tags?.length) {
    filters.tags.forEach((t) => params.append('tags', t))
    params.set('tag_mode', filters.tag_mode ?? 'OR')
  }
  if (filters.include_archived) params.set('include_archived', 'true')
  if (filters.sort) params.set('sort', filters.sort)
  if (filters.order) params.set('order', filters.order)
  params.set('limit', String(filters.limit ?? 100))
  params.set('offset', String(filters.offset ?? 0))

  const qs = params.toString()
  return apiFetch<SearchApplicationsResponse>(`/applications${qs ? `?${qs}` : ''}`)
}

export async function fetchApplicationDetail(id: string): Promise<ApplicationDetail> {
  return apiFetch<ApplicationDetail>(`/applications/${id}`)
}

export async function moveStage(
  applicationId: string,
  payload: {
    to_stage_id: string
    expected_version: number
    reason?: string
    log_simulated_email: boolean
  }
): Promise<ApplicationDetail> {
  return apiFetch<ApplicationDetail>(`/applications/${applicationId}/stage`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function undoStageMove(applicationId: string): Promise<ApplicationDetail> {
  return apiFetch<ApplicationDetail>(`/applications/${applicationId}/stage/undo`, {
    method: 'POST',
  })
}

export async function archiveApplication(
  applicationId: string,
  archived: boolean,
  expectedVersion: number
): Promise<ApplicationDetail> {
  return apiFetch<ApplicationDetail>(`/applications/${applicationId}/archive`, {
    method: 'PATCH',
    body: JSON.stringify({ archived, expected_version: expectedVersion }),
  })
}

export async function createNote(
  applicationId: string,
  payload: { body: string; applicant_wide: boolean; is_pinned: boolean }
) {
  return apiFetch(`/applications/${applicationId}/notes`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function updateNote(
  noteId: string,
  payload: { body?: string; is_pinned?: boolean }
) {
  return apiFetch(`/notes/${noteId}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}

export async function deleteNote(noteId: string): Promise<void> {
  return apiFetch(`/notes/${noteId}`, { method: 'DELETE' })
}

export async function fetchTags(): Promise<Tag[]> {
  const data = await apiFetch<{ items: Tag[] }>('/tags')
  return data.items
}

export async function createTag(name: string, colorHex: string): Promise<Tag> {
  return apiFetch<Tag>('/tags', {
    method: 'POST',
    body: JSON.stringify({ name, color_hex: colorHex }),
  })
}

export async function attachTag(applicationId: string, tagId: string) {
  return apiFetch<{ tags: Tag[] }>(`/applications/${applicationId}/tags/${tagId}`, {
    method: 'PUT',
  })
}

export async function detachTag(applicationId: string, tagId: string): Promise<void> {
  return apiFetch(`/applications/${applicationId}/tags/${tagId}`, { method: 'DELETE' })
}

export async function fetchEmailLogs(params?: {
  application_id?: string
  trigger_type?: string
}): Promise<{ items: EmailLog[]; total: number }> {
  const qs = new URLSearchParams()
  if (params?.application_id) qs.set('application_id', params.application_id)
  if (params?.trigger_type) qs.set('trigger_type', params.trigger_type)
  qs.set('limit', '100')
  return apiFetch<{ items: EmailLog[]; total: number }>(`/email-logs?${qs.toString()}`)
}

export async function sendManualEmail(
  applicationId: string,
  payload: { subject: string; body_text: string }
): Promise<EmailLog> {
  return apiFetch<EmailLog>(`/applications/${applicationId}/email-logs`, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function submitPublicApplication(formData: FormData): Promise<ApplicationDetail> {
  return apiFetch<ApplicationDetail>('/public/applications', {
    method: 'POST',
    body: formData,
  })
}

export async function fetchSampleResumeFile(
  name: string,
  role: string,
  email?: string,
  phone?: string
): Promise<File> {
  const qs = new URLSearchParams({ name, role })
  if (email) qs.set('email', email)
  if (phone) qs.set('phone', phone)
  const res = await fetch(`${API_BASE}/public/sample-resume?${qs.toString()}`)
  if (!res.ok) {
    throw new Error('Could not generate sample PDF')
  }
  const blob = await res.blob()
  return new File([blob], `${name.toLowerCase().replace(/\s+/g, '-')}-resume.pdf`, {
    type: 'application/pdf',
  })
}

export function getResumeUrl(
  resumeFileId: string,
  disposition: 'inline' | 'attachment' = 'inline'
): string {
  return `${API_BASE}/resumes/${resumeFileId}/download?disposition=${disposition}`
}
