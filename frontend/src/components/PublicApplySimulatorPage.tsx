import React, { useState } from 'react'
import { CheckCircle2, FileUp, Sparkles } from 'lucide-react'
import type { Job } from '../types/ats'
import {
  ApiError,
  fetchSampleResumeFile,
  submitPublicApplication,
} from '../api/client'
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
  const [submitting, setSubmitting] = useState(false)
  const [filling, setFilling] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [createdApp, setCreatedApp] = useState<{ id: string; jobId: string } | null>(null)

  const effectiveJobId = jobId || jobs[0]?.id || ''
  const selectedJob = jobs.find((j) => j.id === effectiveJobId)

  async function handleFillSample() {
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
      setCreatedApp({ id: created.id, jobId: created.job.id })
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
    <div className="mx-auto max-w-2xl py-4">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <span className="inline-block rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
              loagma.com/careers/ Simulator
            </span>
            <h1 className="mt-1.5 text-lg font-semibold text-slate-900">
              Public Careers Application Intake
            </h1>
            <p className="text-xs text-slate-500">
              Mirrors Loagma&apos;s public careers form (`POST /api/v1/public/applications`)
              and auto-logs an acknowledgement email to the Outbox.
            </p>
          </div>
          <button
            type="button"
            disabled={filling}
            onClick={handleFillSample}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
          >
            <Sparkles className="h-3.5 w-3.5" />
            {filling ? 'Generating PDF...' : 'Fill Sample Candidate'}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Role Applied To
            </label>
            <select
              value={effectiveJobId}
              onChange={(e) => setJobId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.title} ({j.department})
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Full Name *
              </label>
              <input
                required
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Meera Nair"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700">
                Email Address *
              </label>
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="meera@example.in"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Phone Number *
            </label>
            <input
              required
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98860 44123"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Resume (PDF only, max 10 MB) *
            </label>
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-3 text-xs hover:border-indigo-400 hover:bg-indigo-50/30">
              <span className="flex items-center gap-2 text-slate-600">
                <FileUp className="h-4 w-4 text-indigo-600" />
                {resumeFile ? (
                  <span className="font-semibold text-slate-900">{resumeFile.name}</span>
                ) : (
                  <span>Choose a PDF file or click &ldquo;Fill Sample Candidate&rdquo;</span>
                )}
              </span>
              <input
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => setResumeFile(e.target.files?.[0] ?? null)}
              />
              <span className="rounded-md bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 border border-slate-200">
                Browse
              </span>
            </label>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              Cover Letter <span className="text-slate-400">(Optional)</span>
            </label>
            <textarea
              rows={3}
              value={coverLetter}
              onChange={(e) => setCoverLetter(e.target.value)}
              placeholder="Why are you excited about building with Loagma?"
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {errorMsg}
            </div>
          )}

          {createdApp && (
            <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
              <span className="inline-flex items-center gap-2 font-medium">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Application ingested & simulated acknowledgement email logged!
              </span>
              <button
                type="button"
                onClick={() => onSubmitted(createdApp.id, createdApp.jobId)}
                className="rounded-lg bg-emerald-700 px-3 py-1 font-semibold text-white hover:bg-emerald-800"
              >
                Inspect in Drawer →
              </button>
            </div>
          )}

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Application'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
