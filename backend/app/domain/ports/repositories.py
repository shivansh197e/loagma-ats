from __future__ import annotations

from typing import Any, Protocol

from app.domain.builders.query_builder import QuerySpec
from app.domain.entities.applicant import Applicant
from app.domain.entities.application import Application
from app.domain.entities.collaboration import EmailLog, Note, ResumeFile, StageTransition, Tag
from app.domain.entities.job import Job
from app.domain.entities.stage import PipelineStage


class JobRepository(Protocol):
    def list_jobs(self, status: str | None = None, department: str | None = None) -> list[dict[str, Any]]:
        ...

    def get_job(self, job_id: str) -> Job | None:
        ...

    def create_job_with_stages(self, job: Job, stages: list[PipelineStage]) -> Job:
        ...


class PipelineStageRepository(Protocol):
    def list_stages(self, job_id: str, include_archived: bool = False) -> list[PipelineStage]:
        ...

    def get_stage(self, stage_id: str) -> PipelineStage | None:
        ...

    def get_initial_stage(self, job_id: str) -> PipelineStage | None:
        ...

    def add_stage(self, job_id: str, name: str, stage_type: str, is_terminal: bool, position: int | None, auto_email_template: str | None) -> PipelineStage:
        ...

    def reorder_stages(self, job_id: str, ordered_stage_ids: list[str]) -> list[PipelineStage]:
        ...

    def delete_or_archive_stage(self, job_id: str, stage_id: str, migrate_to_stage_id: str | None = None, actor_name: str = "Admin") -> None:
        ...


class ApplicationReadRepository(Protocol):
    def has_active_application(self, email_normalized: str, job_id: str) -> bool:
        ...

    def get_by_id(self, application_id: str) -> Application | None:
        ...

    def get_notification_context(self, application_id: str) -> dict[str, Any] | None:
        ...

    def get_detail(self, application_id: str) -> dict[str, Any] | None:
        ...

    def search(self, spec: QuerySpec) -> dict[str, Any]:
        ...


class ApplicationWriteRepository(Protocol):
    def upsert_applicant_and_create_application(
        self,
        *,
        applicant: Applicant,
        resume_file: ResumeFile,
        application: Application,
        initial_transition: StageTransition,
    ) -> Application:
        ...

    def update_stage_with_version_check(
        self,
        application: Application,
        expected_version: int,
        transition: StageTransition,
    ) -> Application:
        ...

    def archive_or_restore(
        self, application_id: str, archived: bool, expected_version: int
    ) -> dict[str, Any]:
        ...


class AuditLogRepository(Protocol):
    def list_transitions(self, application_id: str) -> list[dict[str, Any]]:
        ...


class CollaborationRepository(Protocol):
    def create_note(self, note: Note) -> Note:
        ...

    def update_note(self, note_id: str, body: str | None, is_pinned: bool | None) -> Note:
        ...

    def soft_delete_note(self, note_id: str) -> None:
        ...

    def list_tags(self, query: str | None = None) -> list[dict[str, Any]]:
        ...

    def create_tag(self, name: str, color_hex: str) -> dict[str, Any]:
        ...

    def delete_tag(self, tag_id: str, force: bool = False) -> None:
        ...

    def attach_tag(self, application_id: str, tag_id: str, actor_name: str) -> list[dict[str, Any]]:
        ...

    def detach_tag(self, application_id: str, tag_id: str) -> None:
        ...


class EmailLogRepository(Protocol):
    def append_email_log(self, log: EmailLog) -> EmailLog:
        ...

    def list_email_logs(
        self,
        application_id: str | None = None,
        trigger_type: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> dict[str, Any]:
        ...


class ResumeFileRepository(Protocol):
    def get_resume_file(self, resume_file_id: str) -> ResumeFile | None:
        ...
