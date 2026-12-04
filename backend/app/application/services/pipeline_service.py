from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from app.application.commands.command_history import CommandHistory
from app.application.commands.move_stage_command import MoveStageCommand
from app.application.events.domain_events import StageChangedEvent
from app.application.events.event_bus import InMemoryEventBus
from app.domain.entities.job import Job, JobStatus, slugify
from app.domain.entities.stage import PipelineStage
from app.domain.exceptions import ConflictError, NotFoundError
from app.domain.ids import new_uuid7
from app.domain.pipelines.pipeline_factory import get_pipeline_factory
from app.domain.ports.repositories import (
    ApplicationReadRepository,
    ApplicationWriteRepository,
    JobRepository,
    PipelineStageRepository,
)


class PipelineService:
    """Manages per-job stage pipelines, atomic stage moves, and command undo."""

    def __init__(
        self,
        *,
        job_repo: JobRepository,
        stage_repo: PipelineStageRepository,
        app_read_repo: ApplicationReadRepository,
        app_write_repo: ApplicationWriteRepository,
        command_history: CommandHistory,
        event_bus: InMemoryEventBus,
    ) -> None:
        self._job_repo = job_repo
        self._stage_repo = stage_repo
        self._app_read_repo = app_read_repo
        self._app_write_repo = app_write_repo
        self._history = command_history
        self._bus = event_bus

    def list_jobs(
        self, status: str | None = None, department: str | None = None
    ) -> list[dict[str, Any]]:
        return self._job_repo.list_jobs(status=status, department=department)

    def create_job(
        self, title: str, department: str, description: str = ""
    ) -> dict[str, Any]:
        job_id = new_uuid7()
        job = Job(
            id=job_id,
            slug=f"{slugify(title)}-{job_id[:6]}",
            title=title.strip(),
            department=department.strip(),
            status=JobStatus.OPEN,
            description=description.strip(),
            created_at=datetime.now(timezone.utc),
        )
        stages = get_pipeline_factory(department).create_stages(job_id)
        self._job_repo.create_job_with_stages(job, stages)
        jobs = self._job_repo.list_jobs()
        return next(j for j in jobs if j["id"] == job_id)

    def list_stages(
        self, job_id: str, include_archived: bool = False
    ) -> list[PipelineStage]:
        if self._job_repo.get_job(job_id) is None:
            raise NotFoundError("Job not found.")
        return self._stage_repo.list_stages(job_id, include_archived=include_archived)

    def add_stage(
        self,
        job_id: str,
        name: str,
        stage_type: str,
        is_terminal: bool,
        position: int | None,
        auto_email_template: str | None,
    ) -> PipelineStage:
        if self._job_repo.get_job(job_id) is None:
            raise NotFoundError("Job not found.")
        return self._stage_repo.add_stage(
            job_id=job_id,
            name=name,
            stage_type=stage_type,
            is_terminal=is_terminal,
            position=position,
            auto_email_template=auto_email_template,
        )

    def reorder_stages(
        self, job_id: str, ordered_stage_ids: list[str]
    ) -> list[PipelineStage]:
        if self._job_repo.get_job(job_id) is None:
            raise NotFoundError("Job not found.")
        return self._stage_repo.reorder_stages(job_id, ordered_stage_ids)

    def delete_or_archive_stage(
        self,
        job_id: str,
        stage_id: str,
        migrate_to_stage_id: str | None,
        actor_name: str,
    ) -> None:
        if self._job_repo.get_job(job_id) is None:
            raise NotFoundError("Job not found.")
        self._stage_repo.delete_or_archive_stage(
            job_id=job_id,
            stage_id=stage_id,
            migrate_to_stage_id=migrate_to_stage_id,
            actor_name=actor_name,
        )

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
        app = self._app_read_repo.get_by_id(application_id)
        if app is None:
            raise NotFoundError("Application not found.")
        current_stage = self._stage_repo.get_stage(app.current_stage_id)
        target_stage = self._stage_repo.get_stage(to_stage_id)
        job = self._job_repo.get_job(app.job_id)
        if current_stage is None or target_stage is None or job is None:
            raise NotFoundError("Stage or job configuration not found.")

        policy = get_pipeline_factory(job.department).create_transition_policy()
        cmd = MoveStageCommand(
            application=app,
            current_stage=current_stage,
            target_stage=target_stage,
            policy=policy,
            write_repo=self._app_write_repo,
            actor_name=actor_name,
            reason=reason,
            expected_version=expected_version,
        )
        result = cmd.execute()
        self._history.push(application_id, cmd)

        detail = self._app_read_repo.get_detail(application_id)
        assert detail is not None
        self._bus.publish(
            StageChangedEvent(
                application_id=application_id,
                applicant_id=app.applicant_id,
                applicant_name=detail["applicant"]["full_name"],
                applicant_email=detail["applicant"]["email"],
                job_id=job.id,
                job_title=job.title,
                from_stage_id=result.from_stage.id,
                from_stage_name=result.from_stage.name,
                to_stage_id=result.to_stage.id,
                to_stage_name=result.to_stage.name,
                transition_id=result.transition.id,
                template_key=result.to_stage.auto_email_template,
                reason=result.transition.reason,
                actor_name=actor_name,
                log_simulated_email=log_simulated_email,
                is_undo=False,
                occurred_at=result.transition.transitioned_at,
            )
        )
        refreshed = self._app_read_repo.get_detail(application_id)
        assert refreshed is not None
        refreshed["can_undo"] = self._history.has_undo(application_id)
        return refreshed

    def undo_last_stage_move(
        self, *, application_id: str, actor_name: str
    ) -> dict[str, Any]:
        cmd = self._history.pop(application_id)
        if cmd is None:
            raise ConflictError(
                "No recent stage move available to undo for this application.",
                code="NOTHING_TO_UNDO",
            )
        result = cmd.undo()
        detail = self._app_read_repo.get_detail(application_id)
        assert detail is not None
        self._bus.publish(
            StageChangedEvent(
                application_id=application_id,
                applicant_id=result.application.applicant_id,
                applicant_name=detail["applicant"]["full_name"],
                applicant_email=detail["applicant"]["email"],
                job_id=result.application.job_id,
                job_title=detail["job"]["title"],
                from_stage_id=result.from_stage.id,
                from_stage_name=result.from_stage.name,
                to_stage_id=result.to_stage.id,
                to_stage_name=result.to_stage.name,
                transition_id=result.transition.id,
                template_key=None,
                reason="Undo last stage move",
                actor_name=actor_name,
                log_simulated_email=False,
                is_undo=True,
                occurred_at=result.transition.transitioned_at,
            )
        )
        refreshed = self._app_read_repo.get_detail(application_id)
        assert refreshed is not None
        refreshed["can_undo"] = self._history.has_undo(application_id)
        return refreshed

    def archive_or_restore(
        self, application_id: str, archived: bool, expected_version: int
    ) -> dict[str, Any]:
        return self._app_write_repo.archive_or_restore(
            application_id=application_id,
            archived=archived,
            expected_version=expected_version,
        )
