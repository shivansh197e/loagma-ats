from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import exists, func, select

from app.domain.entities.job import Job, JobStatus, slugify
from app.domain.entities.stage import PipelineStage, StageType
from app.domain.exceptions import ConflictError, NotFoundError, ValidationDomainError
from app.domain.ids import new_uuid7
from app.domain.state.application_state import status_for_stage_type
from app.infrastructure.db.database import DatabaseSessionFactory
from app.infrastructure.db.orm_models import (
    ApplicationORM,
    JobORM,
    PipelineStageORM,
    StageTransitionORM,
)


def _to_job(row: JobORM) -> Job:
    return Job(
        id=row.id,
        slug=row.slug,
        title=row.title,
        department=row.department,
        status=JobStatus(row.status),
        description=row.description,
        created_at=row.created_at,
    )


def _to_stage(row: PipelineStageORM) -> PipelineStage:
    return PipelineStage(
        id=row.id,
        job_id=row.job_id,
        name=row.name,
        slug=row.slug,
        position=row.position,
        stage_type=StageType(row.stage_type),
        is_terminal=row.is_terminal,
        is_archived=row.is_archived,
        auto_email_template=row.auto_email_template,
    )


def _apply_stage_positions(session, ordered_stages: list[PipelineStageORM]) -> None:
    """Shift through non-negative offset before assigning 0..N-1 to avoid unique collision."""
    for idx, st in enumerate(ordered_stages):
        st.position = 10000 + idx
    session.flush()
    for idx, st in enumerate(ordered_stages):
        st.position = idx
    session.flush()


class SqlPipelineRepo:
    """Implements JobRepository and PipelineStageRepository."""

    def __init__(self, db: DatabaseSessionFactory) -> None:
        self._db = db

    def list_jobs(
        self, status: str | None = None, department: str | None = None
    ) -> list[dict[str, Any]]:
        with self._db.session_scope() as session:
            stmt = select(JobORM).order_by(JobORM.created_at.asc())
            if status:
                stmt = stmt.where(JobORM.status == status.upper())
            if department:
                stmt = stmt.where(JobORM.department == department)
            jobs = session.scalars(stmt).all()
            if not jobs:
                return []
            job_ids = [j.id for j in jobs]

            stages_rows = session.scalars(
                select(PipelineStageORM)
                .where(
                    PipelineStageORM.job_id.in_(job_ids),
                    PipelineStageORM.is_archived.is_(False),
                )
                .order_by(PipelineStageORM.position.asc())
            ).all()
            counts_rows = session.execute(
                select(
                    ApplicationORM.job_id,
                    ApplicationORM.current_stage_id,
                    func.count(ApplicationORM.id),
                )
                .where(
                    ApplicationORM.job_id.in_(job_ids),
                    ApplicationORM.archived_at.is_(None),
                )
                .group_by(ApplicationORM.job_id, ApplicationORM.current_stage_id)
            ).all()

            stage_counts: dict[str, int] = {}
            job_totals: dict[str, int] = {}
            for job_id, stage_id, cnt in counts_rows:
                stage_counts[stage_id] = cnt
                job_totals[job_id] = job_totals.get(job_id, 0) + cnt

            stages_by_job: dict[str, list[dict[str, Any]]] = {}
            for st in stages_rows:
                stages_by_job.setdefault(st.job_id, []).append(
                    {
                        "id": st.id,
                        "job_id": st.job_id,
                        "name": st.name,
                        "slug": st.slug,
                        "position": st.position,
                        "stage_type": st.stage_type,
                        "is_terminal": st.is_terminal,
                        "is_archived": st.is_archived,
                        "auto_email_template": st.auto_email_template,
                        "application_count": stage_counts.get(st.id, 0),
                    }
                )

            return [
                {
                    "id": j.id,
                    "slug": j.slug,
                    "title": j.title,
                    "department": j.department,
                    "status": j.status,
                    "description": j.description,
                    "created_at": j.created_at.isoformat(),
                    "application_count": job_totals.get(j.id, 0),
                    "stages": stages_by_job.get(j.id, []),
                }
                for j in jobs
            ]

    def get_job(self, job_id: str) -> Job | None:
        with self._db.session_scope() as session:
            row = session.get(JobORM, job_id)
            return _to_job(row) if row else None

    def create_job_with_stages(self, job: Job, stages: list[PipelineStage]) -> Job:
        with self._db.session_scope() as session:
            session.add(
                JobORM(
                    id=job.id,
                    slug=job.slug,
                    title=job.title,
                    department=job.department,
                    status=job.status.value,
                    description=job.description,
                    created_at=job.created_at,
                )
            )
            for st in stages:
                session.add(
                    PipelineStageORM(
                        id=st.id,
                        job_id=st.job_id,
                        name=st.name,
                        slug=st.slug,
                        position=st.position,
                        stage_type=st.stage_type.value,
                        is_terminal=st.is_terminal,
                        is_archived=st.is_archived,
                        auto_email_template=st.auto_email_template,
                    )
                )
        return job

    def list_stages(
        self, job_id: str, include_archived: bool = False
    ) -> list[PipelineStage]:
        with self._db.session_scope() as session:
            stmt = (
                select(PipelineStageORM)
                .where(PipelineStageORM.job_id == job_id)
                .order_by(PipelineStageORM.position.asc())
            )
            if not include_archived:
                stmt = stmt.where(PipelineStageORM.is_archived.is_(False))
            return [_to_stage(r) for r in session.scalars(stmt).all()]

    def get_stage(self, stage_id: str) -> PipelineStage | None:
        with self._db.session_scope() as session:
            row = session.get(PipelineStageORM, stage_id)
            return _to_stage(row) if row else None

    def get_initial_stage(self, job_id: str) -> PipelineStage | None:
        with self._db.session_scope() as session:
            row = session.scalars(
                select(PipelineStageORM)
                .where(
                    PipelineStageORM.job_id == job_id,
                    PipelineStageORM.is_archived.is_(False),
                )
                .order_by(PipelineStageORM.position.asc())
                .limit(1)
            ).first()
            return _to_stage(row) if row else None

    def add_stage(
        self,
        job_id: str,
        name: str,
        stage_type: str,
        is_terminal: bool,
        position: int | None,
        auto_email_template: str | None,
    ) -> PipelineStage:
        clean_name = name.strip()
        if not clean_name:
            raise ValidationDomainError("Stage name cannot be empty.")
        st_type = StageType(stage_type.upper())
        with self._db.session_scope() as session:
            active = session.scalars(
                select(PipelineStageORM)
                .where(
                    PipelineStageORM.job_id == job_id,
                    PipelineStageORM.is_archived.is_(False),
                )
                .order_by(PipelineStageORM.position.asc())
            ).all()

            base_slug = slugify(clean_name)
            existing_slugs = {
                s.slug
                for s in session.scalars(
                    select(PipelineStageORM).where(PipelineStageORM.job_id == job_id)
                ).all()
            }
            slug = base_slug
            suffix = 2
            while slug in existing_slugs:
                slug = f"{base_slug}-{suffix}"
                suffix += 1

            insert_at = len(active) if position is None else max(0, min(position, len(active)))
            new_row = PipelineStageORM(
                id=new_uuid7(),
                job_id=job_id,
                name=clean_name,
                slug=slug,
                position=10000 + len(active) + 1,
                stage_type=st_type.value,
                is_terminal=is_terminal,
                is_archived=False,
                auto_email_template=auto_email_template,
            )
            session.add(new_row)
            reordered = list(active)
            reordered.insert(insert_at, new_row)
            _apply_stage_positions(session, reordered)
            return _to_stage(new_row)

    def reorder_stages(
        self, job_id: str, ordered_stage_ids: list[str]
    ) -> list[PipelineStage]:
        with self._db.session_scope() as session:
            active = session.scalars(
                select(PipelineStageORM)
                .where(
                    PipelineStageORM.job_id == job_id,
                    PipelineStageORM.is_archived.is_(False),
                )
                .order_by(PipelineStageORM.position.asc())
            ).all()
            active_map = {s.id: s for s in active}
            if set(ordered_stage_ids) != set(active_map.keys()) or len(ordered_stage_ids) != len(active):
                raise ValidationDomainError(
                    "ordered_stage_ids must contain all active stage IDs for this job exactly once."
                )

            ordered = [active_map[sid] for sid in ordered_stage_ids]
            _apply_stage_positions(session, ordered)
            return [_to_stage(st) for st in ordered]

    def delete_or_archive_stage(
        self,
        job_id: str,
        stage_id: str,
        migrate_to_stage_id: str | None = None,
        actor_name: str = "Admin",
    ) -> None:
        with self._db.session_scope() as session:
            stage = session.get(PipelineStageORM, stage_id)
            if stage is None or stage.job_id != job_id or stage.is_archived:
                raise NotFoundError("Stage not found for this job.")

            if stage.stage_type == StageType.APPLIED.value:
                raise ConflictError(
                    "Cannot delete or archive the initial APPLIED stage of a job.",
                    code="PROTECTED_STAGE",
                )

            if not stage.is_terminal:
                other_active_non_terminal = session.scalar(
                    select(
                        exists().where(
                            PipelineStageORM.job_id == job_id,
                            PipelineStageORM.id != stage_id,
                            PipelineStageORM.is_archived.is_(False),
                            PipelineStageORM.is_terminal.is_(False),
                        )
                    )
                )
                if not other_active_non_terminal:
                    raise ConflictError(
                        "Cannot delete or archive the last active non-terminal stage on a job.",
                        code="PROTECTED_STAGE",
                    )

            apps_in_stage = session.scalars(
                select(ApplicationORM).where(ApplicationORM.current_stage_id == stage_id)
            ).all()
            if apps_in_stage:
                if not migrate_to_stage_id:
                    raise ConflictError(
                        "Stage currently holds applications. Provide migrate_to_stage_id to move them first.",
                        code="STAGE_NOT_EMPTY",
                    )
                if migrate_to_stage_id == stage_id:
                    raise ValidationDomainError("migrate_to_stage_id must differ from deleted stage.")
                target = session.get(PipelineStageORM, migrate_to_stage_id)
                if target is None or target.job_id != job_id or target.is_archived:
                    raise ValidationDomainError("migrate_to_stage_id must be an active stage in the same job.")
                now = datetime.now(timezone.utc)
                target_status = status_for_stage_type(StageType(target.stage_type))
                for app in apps_in_stage:
                    app.current_stage_id = target.id
                    app.stage_entered_at = now
                    app.version += 1
                    if app.archived_at is None:
                        app.status = target_status
                    session.add(
                        StageTransitionORM(
                            id=new_uuid7(),
                            application_id=app.id,
                            from_stage_id=stage_id,
                            to_stage_id=target.id,
                            actor_name=actor_name,
                            reason=f"Migrated from deleted stage '{stage.name}'",
                            transitioned_at=now,
                        )
                    )
                session.flush()

            has_history = session.scalar(
                select(
                    exists().where(
                        (StageTransitionORM.from_stage_id == stage_id)
                        | (StageTransitionORM.to_stage_id == stage_id)
                    )
                )
            )
            if has_history:
                stage.is_archived = True
            else:
                session.delete(stage)
            session.flush()

            remaining = session.scalars(
                select(PipelineStageORM)
                .where(
                    PipelineStageORM.job_id == job_id,
                    PipelineStageORM.is_archived.is_(False),
                )
                .order_by(PipelineStageORM.position.asc())
            ).all()
            _apply_stage_positions(session, list(remaining))
