from __future__ import annotations

from datetime import datetime
from typing import Any

from app.application.services.collaboration_service import CollaborationService
from app.application.services.intake_service import IntakeService
from app.application.services.pipeline_service import PipelineService
from app.application.services.search_service import SearchService
from app.domain.entities.collaboration import Note, ResumePreview
from app.domain.entities.stage import PipelineStage
from app.domain.pipelines.validation_chain import IntakePayload


class ApplicationAdminFacade:
    """Facade providing a single coarse-grained entry point for all FastAPI routers."""

    def __init__(
        self,
        *,
        intake_service: IntakeService,
        pipeline_service: PipelineService,
        search_service: SearchService,
        collab_service: CollaborationService,
    ) -> None:
        self._intake = intake_service
        self._pipeline = pipeline_service
        self._search = search_service
        self._collab = collab_service

    # Public intake
    def submit_public_application(
        self, payload: IntakePayload, actor_name: str
    ) -> dict[str, Any]:
        return self._intake.submit_public_application(payload, actor_name=actor_name)

    def generate_sample_resume(
        self, name: str, role: str, email: str, phone: str
    ) -> bytes:
        return self._intake.generate_sample_resume(name, role, email, phone)

    # Jobs & Pipeline Stages
    def list_jobs(
        self, status: str | None = None, department: str | None = None
    ) -> list[dict[str, Any]]:
        return self._pipeline.list_jobs(status=status, department=department)

    def create_job(
        self, title: str, department: str, description: str = ""
    ) -> dict[str, Any]:
        return self._pipeline.create_job(title, department, description)

    def list_stages(
        self, job_id: str, include_archived: bool = False
    ) -> list[PipelineStage]:
        return self._pipeline.list_stages(job_id, include_archived=include_archived)

    def add_stage(
        self,
        job_id: str,
        name: str,
        stage_type: str,
        is_terminal: bool,
        position: int | None,
        auto_email_template: str | None,
    ) -> PipelineStage:
        return self._pipeline.add_stage(
            job_id, name, stage_type, is_terminal, position, auto_email_template
        )

    def reorder_stages(
        self, job_id: str, ordered_stage_ids: list[str]
    ) -> list[PipelineStage]:
        return self._pipeline.reorder_stages(job_id, ordered_stage_ids)

    def delete_or_archive_stage(
        self,
        job_id: str,
        stage_id: str,
        migrate_to_stage_id: str | None,
        actor_name: str,
    ) -> None:
        self._pipeline.delete_or_archive_stage(
            job_id, stage_id, migrate_to_stage_id, actor_name
        )

    # Search & Detail
    def search_applications(self, **kwargs: Any) -> dict[str, Any]:
        return self._search.search_applications(**kwargs)

    def get_application_detail(self, application_id: str) -> dict[str, Any]:
        return self._search.get_application_detail(application_id)

    def get_resume_preview(self, resume_file_id: str) -> ResumePreview:
        return self._search.get_resume_preview(resume_file_id)

    # Stage moves, undo & archive
    def move_application_stage(
        self,
        *,
        application_id: str,
        to_stage_id: str,
        expected_version: int,
        reason: str | None,
        log_simulated_email: bool,
        actor_name: str,
    ) -> dict[str, Any]:
        return self._pipeline.move_application_stage(
            application_id=application_id,
            to_stage_id=to_stage_id,
            expected_version=expected_version,
            reason=reason,
            log_simulated_email=log_simulated_email,
            actor_name=actor_name,
        )

    def undo_last_stage_move(
        self, *, application_id: str, actor_name: str
    ) -> dict[str, Any]:
        return self._pipeline.undo_last_stage_move(
            application_id=application_id, actor_name=actor_name
        )

    def archive_or_restore(
        self, application_id: str, archived: bool, expected_version: int
    ) -> dict[str, Any]:
        return self._pipeline.archive_or_restore(
            application_id, archived, expected_version
        )

    # Collaboration & Email Outbox
    def create_note(
        self,
        *,
        application_id: str,
        body: str,
        applicant_wide: bool,
        is_pinned: bool,
        actor_name: str,
    ) -> Note:
        return self._collab.create_note(
            application_id=application_id,
            body=body,
            applicant_wide=applicant_wide,
            is_pinned=is_pinned,
            actor_name=actor_name,
        )

    def update_note(
        self, note_id: str, body: str | None = None, is_pinned: bool | None = None
    ) -> Note:
        return self._collab.update_note(note_id, body=body, is_pinned=is_pinned)

    def delete_note(self, note_id: str) -> None:
        self._collab.delete_note(note_id)

    def list_tags(self, query: str | None = None) -> list[dict[str, Any]]:
        return self._collab.list_tags(query=query)

    def create_tag(self, name: str, color_hex: str) -> dict[str, Any]:
        return self._collab.create_tag(name, color_hex)

    def delete_tag(self, tag_id: str, force: bool = False) -> None:
        self._collab.delete_tag(tag_id, force=force)

    def attach_tag(
        self, application_id: str, tag_id: str, actor_name: str
    ) -> list[dict[str, Any]]:
        return self._collab.attach_tag(application_id, tag_id, actor_name)

    def detach_tag(self, application_id: str, tag_id: str) -> None:
        self._collab.detach_tag(application_id, tag_id)

    def list_email_logs(
        self,
        *,
        application_id: str | None = None,
        trigger_type: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> dict[str, Any]:
        return self._collab.list_email_logs(
            application_id=application_id,
            trigger_type=trigger_type,
            limit=limit,
            offset=offset,
        )

    def send_manual_email(
        self,
        *,
        application_id: str,
        subject: str,
        body_text: str,
        actor_name: str,
    ) -> dict[str, Any]:
        return self._collab.send_manual_email(
            application_id=application_id,
            subject=subject,
            body_text=body_text,
            actor_name=actor_name,
        )
