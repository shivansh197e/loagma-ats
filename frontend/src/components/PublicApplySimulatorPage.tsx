import React, { useState } from 'react'
import { ArrowRight, CheckCircle2, FileText, FileUp, Sparkles, X } from 'lucide-react'
import type { Job } from '../types/ats'
import {
  ApiError,
  fetchSampleResumeFile,
  submitPublicApplication,
} from '../api/client'
import { formatFileSize } from '../utils/format'
import { useToast } from './ToastProvider'

interface PublicApplySimulatorPageProps {
  jobs: Job[]
  onCreated?: () => void
  onSubmitted: (applicationId: string, jobId: string) => void
}

const SAMPLE_CANDIDATES = [
  {
    name: 'Meera Nair',
    email: 'meera.nair@example.in',
    phone: '+91 98860 44123',
    cover:
      'Built FastAPI inventory sync and kirana credit-ledger services for 1,200+ B2B stores in Bengaluru.',
  },
  {
    name: 'Kabir Sharma',
    email: 'kabir.sharma@example.in',
    phone: '+91 99102 77341',
    cover:
      '5 years leading B2B wholesale grocery onboarding and route economics across NCR and Bengaluru.',
  },
]

function isPdfFile(file: File): boolean {
  return (
    file.type === 'application/pdf' ||
    file.name.toLowerCase().endsWith('.pdf')
  )
}

export function PublicApplySimulatorPage({
  jobs,
  onCreated,
  onSubmitted,
}: PublicApplySimulatorPageProps) {
  const { pushToast } = useToast()
  const [jobId, setJobId] = useState(jobs[0]?.id ?? '')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [coverLetter, setCoverLetter] = useState('')
  const [resumeFile, setResumeFile] = useState<File | null>(null)
  const [isDragOver, setIsDragOver] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [filling, setFilling] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [createdApp, setCreatedApp] = useState<{
    id: string
    jobId: string
    candidateName: string
  } | null>(null)

  const effectiveJobId = jobId || jobs[0]?.id || ''
  const selectedJob = jobs.find((j) => j.id === effectiveJobId)

  function handleSelectPdfFile(file: File | null) {
    if (!file) return
    if (!isPdfFile(file)) {
      setErrorMsg('Please attach a valid PDF resume (.pdf).')
      return
    }
    setErrorMsg(null)
    setResumeFile(file)
  }

  async function handleFillSample() {
    setCreatedApp(null)
    setFilling(true)
    setErrorMsg(null)
    try {
      const sample =
        SAMPLE_CANDIDATES[Math.floor(Math.random() * SAMPLE_CANDIDATES.length)]
      const uniqueSuffix = Math.floor(100 + Math.random() * 900)
      const uniqueEmail = sample.email.replace('@', `+${uniqueSuffix}@`)
      setName(sample.name)
      setEmail(uniqueEmail)
      setPhone(sample.phone)
      setCoverLetter(sample.cover)
      const pdf = await fetchSampleResumeFile(
        sample.name,
        selectedJob?.title ?? 'Founding Engineer',
        uniqueEmail,
        sample.phone
      )
      setResumeFile(pdf)
    } catch {
      setErrorMsg('Failed to generate sample PDF from backend.')
    } finally {
      setFilling(false)
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setCreatedApp(null)
    setErrorMsg(null)
    if (!resumeFile) {
      setErrorMsg('Please attach a PDF resume before submitting.')
      return
    }
    setSubmitting(true)
    try {
      const fd = new FormData()
      fd.append('job_id', effectiveJobId)
      fd.append('name', name)
      fd.append('email', email)
      fd.append('phone', phone)
      fd.append('resume', resumeFile)
      if (coverLetter.trim()) {
        fd.append('cover_letter', coverLetter.trim())
      }
      const created = await submitPublicApplication(fd)
      setCreatedApp({
        id: created.id,
        jobId: created.job.id,
        candidateName: created.applicant.full_name,
      })
      setName('')
      setEmail('')
      setPhone('')
      setCoverLetter('')
      setResumeFile(null)
      onCreated?.()
      pushToast(`Application received for ${created.applicant.full_name}`, 'success', {
        label: 'Open in Admin',
        onClick: () => onSubmitted(created.id, created.job.id),
      })
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message)
      } else {
        setErrorMsg('Submission failed. Please verify backend connectivity.')
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-3xl py-2 sm:py-4">
      <div className="mb-5 rounded-[14px] border border-[#e8e4d4] bg-[radial-gradient(ellipse_at_top,_rgba(234,186,50,0.22),_rgba(215,203,117,0.14)_45%,_#fafaf7_80%)] px-6 py-7 shadow-loagma-sm">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl">
            <span className="inline-flex items-center rounded-full border border-[#eaba32]/60 bg-[#fdf4d6] px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#6b4a00]">
              LOAGMA CAREERS · PUBLIC FORM SIMULATOR
            </span>
            <h1 className="mt-3 font-serif text-2xl font-semibold tracking-tight text-[#702003] sm:text-3xl">
              Apply to Build Loagma
            </h1>
            <p className="mt-1.5 text-xs leading-relaxed text-[#5c5648] sm:text-sm">
              Mirrors Loagma&apos;s public careers intake (
              <code className="rounded bg-[#f2efe4] px-1.5 py-0.5 font-mono text-[11px] text-[#702003]">
                POST /api/v1/public/applications
              </code>
              ) and automatically logs a simulated acknowledgement email to the Outbox.
            </p>
          </div>
          <button
            type="button"
            disabled={filling}
            onClick={handleFillSample}
            className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#eaba32] px-3.5 py-2 text-xs font-semibold text-[#1a1611] shadow-loagma-sm transition-colors hover:bg-[#d9a81f] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {filling ? 'Generating PDF...' : 'Fill Sample Candidate'}
          </button>
        </div>
      </div>

      <div className="rounded-[14px] border border-[#e8e4d4] border-t-[3px] border-t-[#eaba32] bg-white p-6 shadow-loagma-drawer">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="apply-role"
                className="mb-1.5 block text-xs font-semibold text-[#1a1611]"
              >
                Role Applied To
              </label>
              <select
                id="apply-role"
                value={effectiveJobId}
                onChange={(e) => setJobId(e.target.value)}
                className="w-full rounded-[8px] border border-[#e8e4d4] bg-[#fafaf7] px-3 py-2 text-xs font-medium text-[#1a1611] focus:border-[#eaba32] focus:bg-white focus:outline-none"
              >
                {jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.title} ({j.department})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="apply-name"
                className="mb-1.5 block text-xs font-semibold text-[#1a1611]"
              >
                Full Name <span className="text-[#9b2c20]">*</span>
              </label>
              <input
                id="apply-name"
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Meera Nair"
                className="w-full rounded-[8px] border border-[#e8e4d4] bg-[#fafaf7] px-3 py-2 text-xs text-[#1a1611] placeholder:text-[#8a8372] focus:border-[#eaba32] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="apply-email"
                className="mb-1.5 block text-xs font-semibold text-[#1a1611]"
              >
                Email Address <span className="text-[#9b2c20]">*</span>
              </label>
              <input
                id="apply-email"
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="meera@example.in"
                className="w-full rounded-[8px] border border-[#e8e4d4] bg-[#fafaf7] px-3 py-2 text-xs text-[#1a1611] placeholder:text-[#8a8372] focus:border-[#eaba32] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="apply-phone"
                className="mb-1.5 block text-xs font-semibold text-[#1a1611]"
              >
                Phone Number <span className="text-[#9b2c20]">*</span>
              </label>
              <input
                id="apply-phone"
                required
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98860 44123"
                className="w-full rounded-[8px] border border-[#e8e4d4] bg-[#fafaf7] px-3 py-2 text-xs tabular-nums text-[#1a1611] placeholder:text-[#8a8372] focus:border-[#eaba32] focus:bg-white focus:outline-none"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-[#1a1611]">
                Resume (PDF only, max 10 MB) <span className="text-[#9b2c20]">*</span>
              </label>
              <label
                onDragEnter={(e) => {
                  e.preventDefault()
                  setIsDragOver(true)
                }}
                onDragOver={(e) => {
                  e.preventDefault()
                  if (!isDragOver) setIsDragOver(true)
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    setIsDragOver(false)
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault()
                  setIsDragOver(false)
                  const dropped = e.dataTransfer.files?.[0] ?? null
                  handleSelectPdfFile(dropped)
                }}
                className={`flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-[12px] border-2 border-dashed px-4 py-3.5 text-xs transition-colors ${
                  isDragOver
                    ? 'border-[#702003] bg-[#fbeae5]/60'
                    : 'border-[#d7cb75] bg-[#faf7ec] hover:border-[#702003]/50'
                }`}
              >
                <span className="flex min-w-0 items-center gap-2.5 text-[#5c5648]">
                  <FileUp className="h-4 w-4 shrink-0 text-[#702003]" />
                  {resumeFile ? (
                    <span className="inline-flex min-w-0 items-center gap-2 rounded-[8px] border border-[#d7cb75] bg-white px-2.5 py-1 text-xs">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-[#702003]" />
                      <span className="truncate font-semibold text-[#1a1611]">
                        {resumeFile.name}
                      </span>
                      <span className="shrink-0 tabular-nums text-[11px] text-[#6e6859]">
                        {formatFileSize(resumeFile.size)}
                      </span>
                      <button
                        type="button"
                        aria-label="Remove attached PDF"
                        onClick={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          setResumeFile(null)
                        }}
                        className="rounded p-0.5 text-[#6e6859] hover:bg-[#fdecec] hover:text-[#9b2c20]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ) : (
                    <span>
                      Drop a PDF resume here, browse, or click &ldquo;Fill Sample Candidate&rdquo;
                    </span>
                  )}
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    handleSelectPdfFile(e.target.files?.[0] ?? null)
                    e.currentTarget.value = ''
                  }}
                />
                <span className="shrink-0 rounded-[8px] border border-[#e8e4d4] bg-white px-3 py-1 text-[11px] font-semibold text-[#1a1611] shadow-loagma-sm">
                  Browse PDF
                </span>
              </label>
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="apply-cover-letter"
                className="mb-1.5 block text-xs font-semibold text-[#1a1611]"
              >
                Cover Letter <span className="font-normal text-[#6e6859]">(Optional)</span>
              </label>
              <textarea
                id="apply-cover-letter"
                rows={3}
                value={coverLetter}
                onChange={(e) => setCoverLetter(e.target.value)}
                placeholder="Why are you excited about building with Loagma?"
                className="w-full rounded-[8px] border border-[#e8e4d4] bg-[#fafaf7] px-3 py-2 text-xs text-[#1a1611] placeholder:text-[#8a8372] focus:border-[#eaba32] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          {errorMsg && (
            <div
              role="alert"
              className="rounded-[10px] border border-[#c0392b]/35 bg-[#fdecec] px-3.5 py-2.5 text-xs font-medium text-[#9b2c20]"
            >
              {errorMsg}
            </div>
          )}

          {createdApp && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[12px] border border-[#17a589]/40 bg-[#e6f7f3] px-4 py-3 text-xs text-[#0d6e5b]">
              <span className="inline-flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#17a589]" />
                Application ingested for {createdApp.candidateName} &amp; simulated acknowledgement email logged!
              </span>
              <button
                type="button"
                onClick={() => onSubmitted(createdApp.id, createdApp.jobId)}
                className="inline-flex items-center gap-1.5 rounded-[8px] bg-[#0d6e5b] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#095244]"
              >
                Inspect in Admin Drawer
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-[8px] bg-[#702003] px-5 py-2.5 text-xs font-semibold text-white shadow-loagma-sm transition-colors hover:bg-[#541702] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Application'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
