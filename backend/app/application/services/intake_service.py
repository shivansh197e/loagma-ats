from __future__ import annotations

from datetime import datetime, timezone

from app.application.events.domain_events import ApplicationSubmittedEvent
from app.application.events.event_bus import InMemoryEventBus
from app.application.services.search_service import enrich_application_detail
from app.config.settings import get_settings
from app.domain.entities.applicant import Applicant, normalize_email, normalize_phone_e164
from app.domain.entities.application import Application
from app.domain.entities.collaboration import ResumeFile, StageTransition
from app.domain.entities.cover_letter import make_cover_letter
from app.domain.entities.job import JobStatus
from app.domain.exceptions import NotFoundError, ValidationDomainError
from app.domain.ids import new_uuid7
from app.domain.pipelines.validation_chain import (
    DuplicateApplicationValidator,
    IntakePayload,
    RequiredFieldsValidator,
    ResumeFormatValidator,
)
from app.domain.ports.repositories import (
    ApplicationReadRepository,
    ApplicationWriteRepository,
    JobRepository,
    PipelineStageRepository,
)
from app.domain.ports.storage_port import ResumeStoragePort, SampleResumeGenerator


class IntakeService:
    """Orchestrates public careers form submission through validation, storage, and events."""

    def __init__(
        self,
        *,
        job_repo: JobRepository,
        stage_repo: PipelineStageRepository,
        app_read_repo: ApplicationReadRepository,
        app_write_repo: ApplicationWriteRepository,
        storage_port: ResumeStoragePort,
        event_bus: InMemoryEventBus,
        sample_pdf_fn: SampleResumeGenerator,
    ) -> None:
        self._job_repo = job_repo
        self._stage_repo = stage_repo
        self._app_read_repo = app_read_repo
        self._app_write_repo = app_write_repo
        self._storage = storage_port
        self._bus = event_bus
        self._sample_pdf_fn = sample_pdf_fn

    def generate_sample_resume(
        self, name: str, role: str, email: str, phone: str
    ) -> bytes:
        return self._sample_pdf_fn(name, role, email, phone)

    def submit_public_application(self, payload: IntakePayload, actor_name: str) -> dict:
        settings = get_settings()
        chain = RequiredFieldsValidator()
        chain.set_next(ResumeFormatValidator(settings.max_resume_bytes)).set_next(
            DuplicateApplicationValidator(self._app_read_repo.has_active_application)
        )
        chain.handle(payload)

        job = self._job_repo.get_job(payload.job_id)
        if job is None:
            raise NotFoundError("Selected job does not exist.")
        if job.status != JobStatus.OPEN:
            raise ValidationDomainError("This job is not currently accepting applications.")

        initial_stage = self._stage_repo.get_initial_stage(job.id)
        if initial_stage is None:
            raise NotFoundError("Initial pipeline stage is not configured for this job.")

        stored = self._storage.save(payload.resume_filename, payload.resume_bytes)
        now = datetime.now(timezone.utc)

        applicant = Applicant(
            id=new_uuid7(),
            email_normalized=normalize_email(payload.email),
            email_raw=payload.email.strip(),
            full_name=payload.full_name.strip(),
            phone_e164=normalize_phone_e164(payload.phone),
            phone_raw=payload.phone.strip(),
            created_at=now,
        )
        resume_file = ResumeFile(
            id=new_uuid7(),
            sha256_hex=stored.sha256_hex,
            original_filename=stored.original_filename,
            mime_type=stored.mime_type,
            size_bytes=stored.size_bytes,
            storage_backend=stored.storage_backend,
            storage_key=stored.storage_key,
            extracted_text=stored.extracted_text,
            created_at=now,
        )
        application = Application(
            id=new_uuid7(),
            job_id=job.id,
            applicant_id=applicant.id,
            current_stage_id=initial_stage.id,
            resume_file_id=resume_file.id,
            cover_letter=make_cover_letter(payload.cover_letter),
            status="ACTIVE",
            version=1,
            applied_at=now,
            stage_entered_at=now,
            source=payload.source,
        )
        initial_transition = StageTransition(
            id=new_uuid7(),
            application_id=application.id,
            from_stage_id=None,
            to_stage_id=initial_stage.id,
            actor_name=actor_name,
            reason="Public careers form submission",
            transitioned_at=now,
        )

        persisted = self._app_write_repo.upsert_applicant_and_create_application(
            applicant=applicant,
            resume_file=resume_file,
            application=application,
            initial_transition=initial_transition,
        )

        self._bus.publish(
            ApplicationSubmittedEvent(
                application_id=persisted.id,
                applicant_id=persisted.applicant_id,
                applicant_name=applicant.full_name,
                applicant_email=applicant.email_raw,
                job_id=job.id,
                job_title=job.title,
                initial_stage_id=initial_stage.id,
                initial_stage_name=initial_stage.name,
                transition_id=initial_transition.id,
                template_key=initial_stage.auto_email_template,
                actor_name=actor_name,
                occurred_at=now,
            )
        )

        detail = self._app_read_repo.get_detail(persisted.id)
        assert detail is not None
        return enrich_application_detail(detail, False)
