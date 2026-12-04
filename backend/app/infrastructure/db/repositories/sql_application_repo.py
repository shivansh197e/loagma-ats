from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import and_, asc, desc, func, or_, select, update
from sqlalchemy.exc import IntegrityError

from app.domain.builders.query_builder import QuerySpec
from app.domain.entities.applicant import Applicant
from app.domain.entities.application import Application
from app.domain.entities.collaboration import ResumeFile, StageTransition
from app.domain.exceptions import DuplicateApplicationError, NotFoundError, OptimisticLockError
from app.infrastructure.db.database import DatabaseSessionFactory
from app.infrastructure.db.orm_models import (
    ApplicantORM,
    ApplicationORM,
    ApplicationTagORM,
    EmailLogORM,
    JobORM,
    NoteORM,
    PipelineStageORM,
    ResumeFileORM,
    StageTransitionORM,
    TagORM,
)


def _to_domain_application(row: ApplicationORM) -> Application:
    return Application(
        id=row.id,
        job_id=row.job_id,
        applicant_id=row.applicant_id,
        current_stage_id=row.current_stage_id,
        resume_file_id=row.resume_file_id,
        cover_letter=row.cover_letter,
        status=row.status,
        version=row.version,
        applied_at=row.applied_at,
        stage_entered_at=row.stage_entered_at,
        source=row.source,
        archived_at=row.archived_at,
    )


class SqlApplicationRepository:
    """Implements ApplicationReadRepository, ApplicationWriteRepository, and ResumeFileRepository."""

    def __init__(self, db: DatabaseSessionFactory) -> None:
        self._db = db

    def has_active_application(self, email_normalized: str, job_id: str) -> bool:
        with self._db.session_scope() as session:
            count = session.scalar(
                select(func.count(ApplicationORM.id))
                .join(ApplicantORM, ApplicantORM.id == ApplicationORM.applicant_id)
                .where(
                    ApplicantORM.email_normalized == email_normalized,
                    ApplicationORM.job_id == job_id,
                    ApplicationORM.status.notin_(["WITHDRAWN", "ARCHIVED"]),
                )
            )
            return bool(count and count > 0)

    def get_by_id(self, application_id: str) -> Application | None:
        with self._db.session_scope() as session:
            row = session.get(ApplicationORM, application_id)
            return _to_domain_application(row) if row else None

    def get_resume_file(self, resume_file_id: str) -> ResumeFile | None:
        with self._db.session_scope() as session:
            row = session.get(ResumeFileORM, resume_file_id)
            if row is None:
                return None
            return ResumeFile(
                id=row.id,
                sha256_hex=row.sha256_hex,
                original_filename=row.original_filename,
                mime_type=row.mime_type,
                size_bytes=row.size_bytes,
                storage_backend=row.storage_backend,
                storage_key=row.storage_key,
                extracted_text=row.extracted_text,
                created_at=row.created_at,
            )

    def upsert_applicant_and_create_application(
        self,
        *,
        applicant: Applicant,
        resume_file: ResumeFile,
        application: Application,
        initial_transition: StageTransition,
    ) -> Application:
        with self._db.session_scope() as session:
            existing_app_user = session.scalars(
                select(ApplicantORM).where(
                    ApplicantORM.email_normalized == applicant.email_normalized
                )
            ).first()
            if existing_app_user is not None:
                existing_app_user.full_name = applicant.full_name
                existing_app_user.phone_e164 = applicant.phone_e164
                existing_app_user.phone_raw = applicant.phone_raw
                applicant_id = existing_app_user.id
            else:
                session.add(
                    ApplicantORM(
                        id=applicant.id,
                        email_normalized=applicant.email_normalized,
                        email_raw=applicant.email_raw,
                        full_name=applicant.full_name,
                        phone_e164=applicant.phone_e164,
                        phone_raw=applicant.phone_raw,
                        created_at=applicant.created_at,
                    )
                )
                applicant_id = applicant.id

            existing_resume = session.scalars(
                select(ResumeFileORM).where(
                    ResumeFileORM.sha256_hex == resume_file.sha256_hex
                )
            ).first()
            if existing_resume is not None:
                resume_file_id = existing_resume.id
            else:
                session.add(
                    ResumeFileORM(
                        id=resume_file.id,
                        sha256_hex=resume_file.sha256_hex,
                        original_filename=resume_file.original_filename,
                        mime_type=resume_file.mime_type,
                        size_bytes=resume_file.size_bytes,
                        storage_backend=resume_file.storage_backend,
                        storage_key=resume_file.storage_key,
                        extracted_text=resume_file.extracted_text,
                        created_at=resume_file.created_at,
                    )
                )
                resume_file_id = resume_file.id

            session.flush()
            app_row = ApplicationORM(
                id=application.id,
                job_id=application.job_id,
                applicant_id=applicant_id,
                current_stage_id=application.current_stage_id,
                resume_file_id=resume_file_id,
                cover_letter=application.cover_letter.raw_value(),
                source=application.source,
                status=application.status,
                version=application.version,
                applied_at=application.applied_at,
                stage_entered_at=application.stage_entered_at,
                archived_at=application.archived_at,
            )
            session.add(app_row)
            session.add(
                StageTransitionORM(
                    id=initial_transition.id,
                    application_id=application.id,
                    from_stage_id=None,
                    to_stage_id=initial_transition.to_stage_id,
                    actor_name=initial_transition.actor_name,
                    reason=initial_transition.reason,
                    transitioned_at=initial_transition.transitioned_at,
                )
            )
            try:
                session.flush()
            except IntegrityError as exc:
                raise DuplicateApplicationError(
                    "An active application with this email already exists for this job."
                ) from exc
            return _to_domain_application(app_row)

    def update_stage_with_version_check(
        self,
        application: Application,
        expected_version: int,
        transition: StageTransition,
    ) -> Application:
        with self._db.session_scope() as session:
            result = session.execute(
                update(ApplicationORM)
                .where(
                    ApplicationORM.id == application.id,
                    ApplicationORM.version == expected_version,
                )
                .values(
                    current_stage_id=application.current_stage_id,
                    status=application.status,
                    stage_entered_at=application.stage_entered_at,
                    version=application.version,
                )
            )
            if result.rowcount != 1:
                raise OptimisticLockError()
            session.add(
                StageTransitionORM(
                    id=transition.id,
                    application_id=transition.application_id,
                    from_stage_id=transition.from_stage_id,
                    to_stage_id=transition.to_stage_id,
                    actor_name=transition.actor_name,
                    reason=transition.reason,
                    transitioned_at=transition.transitioned_at,
                )
            )
            session.flush()
            row = session.get(ApplicationORM, application.id)
            assert row is not None
            return _to_domain_application(row)

    def archive_or_restore(
        self, application_id: str, archived: bool, expected_version: int
    ) -> dict[str, Any]:
        with self._db.session_scope() as session:
            row = session.get(ApplicationORM, application_id)
            if row is None:
                raise NotFoundError("Application not found.")
            stage = session.get(PipelineStageORM, row.current_stage_id)
            assert stage is not None
            if archived:
                new_status = "ARCHIVED"
                archived_at = datetime.now(timezone.utc)
            else:
                if stage.stage_type == "HIRED":
                    new_status = "HIRED"
                elif stage.stage_type == "REJECTED":
                    new_status = "REJECTED"
                elif stage.stage_type == "WITHDRAWN":
                    new_status = "WITHDRAWN"
                else:
                    new_status = "ACTIVE"
                archived_at = None

            result = session.execute(
                update(ApplicationORM)
                .where(
                    ApplicationORM.id == application_id,
                    ApplicationORM.version == expected_version,
                )
                .values(
                    status=new_status,
                    archived_at=archived_at,
                    version=expected_version + 1,
                )
            )
            if result.rowcount != 1:
                raise OptimisticLockError()
        detail = self.get_detail(application_id)
        assert detail is not None
        return detail

    def search(self, spec: QuerySpec) -> dict[str, Any]:
        with self._db.session_scope() as session:
            base_stmt = (
                select(
                    ApplicationORM,
                    ApplicantORM,
                    JobORM,
                    PipelineStageORM,
                    ResumeFileORM,
                )
                .join(ApplicantORM, ApplicantORM.id == ApplicationORM.applicant_id)
                .join(JobORM, JobORM.id == ApplicationORM.job_id)
                .join(PipelineStageORM, PipelineStageORM.id == ApplicationORM.current_stage_id)
                .join(ResumeFileORM, ResumeFileORM.id == ApplicationORM.resume_file_id)
            )

            filters = []
            if not spec.include_archived:
                filters.append(ApplicationORM.archived_at.is_(None))
            if spec.job_id:
                filters.append(ApplicationORM.job_id == spec.job_id)
            if spec.stage_id:
                filters.append(ApplicationORM.current_stage_id == spec.stage_id)
            if spec.status:
                filters.append(ApplicationORM.status == spec.status)
            if spec.applied_from:
                filters.append(ApplicationORM.applied_at >= spec.applied_from)
            if spec.applied_to:
                filters.append(ApplicationORM.applied_at <= spec.applied_to)
            if spec.search_text:
                pattern = f"%{spec.search_text.lower()}%"
                filters.append(
                    or_(
                        func.lower(ApplicantORM.full_name).like(pattern),
                        func.lower(ApplicantORM.email_normalized).like(pattern),
                        func.lower(ApplicantORM.phone_raw).like(pattern),
                        func.lower(func.coalesce(ApplicationORM.cover_letter, "")).like(pattern),
                        func.lower(ResumeFileORM.extracted_text).like(pattern),
                    )
                )
            if spec.tag_ids:
                if spec.tag_mode == "AND":
                    subq = (
                        select(ApplicationTagORM.application_id)
                        .where(ApplicationTagORM.tag_id.in_(spec.tag_ids))
                        .group_by(ApplicationTagORM.application_id)
                        .having(func.count(func.distinct(ApplicationTagORM.tag_id)) == len(set(spec.tag_ids)))
                    )
                    filters.append(ApplicationORM.id.in_(subq))
                else:
                    subq = select(ApplicationTagORM.application_id).where(
                        ApplicationTagORM.tag_id.in_(spec.tag_ids)
                    )
                    filters.append(ApplicationORM.id.in_(subq))

            where_clause = and_(*filters) if filters else None
            if where_clause is not None:
                base_stmt = base_stmt.where(where_clause)

            total = session.scalar(select(func.count()).select_from(base_stmt.subquery())) or 0

            # Metrics scoped to job_id & archive toggle
            metric_stmt = select(
                ApplicationORM.status,
                PipelineStageORM.slug,
                func.count(ApplicationORM.id),
            ).join(PipelineStageORM, PipelineStageORM.id == ApplicationORM.current_stage_id)
            if not spec.include_archived:
                metric_stmt = metric_stmt.where(ApplicationORM.archived_at.is_(None))
            if spec.job_id:
                metric_stmt = metric_stmt.where(ApplicationORM.job_id == spec.job_id)
            metric_stmt = metric_stmt.group_by(ApplicationORM.status, PipelineStageORM.slug)

            metrics = {"total": 0, "active": 0, "offer": 0, "hired": 0, "rejected": 0}
            for st_status, st_slug, cnt in session.execute(metric_stmt).all():
                metrics["total"] += cnt
                if st_status == "ACTIVE":
                    metrics["active"] += cnt
                    if "offer" in (st_slug or ""):
                        metrics["offer"] += cnt
                elif st_status == "HIRED":
                    metrics["hired"] += cnt
                elif st_status == "REJECTED":
                    metrics["rejected"] += cnt

            order_fn = asc if spec.sort_order == "asc" else desc
            if spec.sort_by == "stage_position":
                sort_cols = [order_fn(PipelineStageORM.position), desc(ApplicationORM.applied_at)]
            elif spec.sort_by == "updated_at":
                sort_cols = [order_fn(ApplicationORM.stage_entered_at), desc(ApplicationORM.id)]
            else:
                sort_cols = [order_fn(ApplicationORM.applied_at), order_fn(ApplicationORM.id)]

            rows = session.execute(
                base_stmt.order_by(*sort_cols).limit(spec.limit).offset(spec.offset)
            ).all()

            app_ids = [r[0].id for r in rows]
            applicant_ids = [r[1].id for r in rows]

            tags_by_app: dict[str, list[dict[str, Any]]] = {}
            note_counts_by_app: dict[str, int] = {}
            if app_ids:
                tag_rows = session.execute(
                    select(ApplicationTagORM.application_id, TagORM)
                    .join(TagORM, TagORM.id == ApplicationTagORM.tag_id)
                    .where(ApplicationTagORM.application_id.in_(app_ids))
                    .order_by(TagORM.name.asc())
                ).all()
                for app_id, tag in tag_rows:
                    tags_by_app.setdefault(app_id, []).append(
                        {
                            "id": tag.id,
                            "name": tag.name,
                            "slug": tag.slug,
                            "color_hex": tag.color_hex,
                        }
                    )

                # Count notes scoped to app OR applicant-wide
                notes = session.execute(
                    select(NoteORM.applicant_id, NoteORM.application_id)
                    .where(
                        NoteORM.deleted_at.is_(None),
                        NoteORM.applicant_id.in_(applicant_ids),
                    )
                ).all()
                for app, applicant, *_ in rows:
                    note_counts_by_app[app.id] = sum(
                        1
                        for n_applicant_id, n_app_id in notes
                        if n_applicant_id == applicant.id
                        and (n_app_id is None or n_app_id == app.id)
                    )

            items = []
            for app, applicant, job, stage, resume in rows:
                items.append(
                    {
                        "stage_entered_at": app.stage_entered_at.isoformat(),
                        "is_terminal": stage.is_terminal,
                        "tags": tags_by_app.get(app.id, []),
                        "note_count": note_counts_by_app.get(app.id, 0),
                        "base": {
                            "id": app.id,
                            "job_id": job.id,
                            "job_title": job.title,
                            "job_department": job.department,
                            "applicant_id": applicant.id,
                            "applicant_name": applicant.full_name,
                            "applicant_email": applicant.email_raw,
                            "applicant_phone": applicant.phone_raw,
                            "current_stage_id": stage.id,
                            "current_stage_name": stage.name,
                            "current_stage_slug": stage.slug,
                            "current_stage_type": stage.stage_type,
                            "is_terminal": stage.is_terminal,
                            "resume_file_id": resume.id,
                            "resume_filename": resume.original_filename,
                            "has_cover_letter": bool(app.cover_letter and app.cover_letter.strip()),
                            "status": app.status,
                            "version": app.version,
                            "applied_at": app.applied_at.isoformat(),
                            "stage_entered_at": app.stage_entered_at.isoformat(),
                            "archived_at": app.archived_at.isoformat() if app.archived_at else None,
                        },
                    }
                )
            return {"items": items, "total": total, "metrics": metrics}

    def get_detail(self, application_id: str) -> dict[str, Any] | None:
        with self._db.session_scope() as session:
            row = session.execute(
                select(
                    ApplicationORM,
                    ApplicantORM,
                    JobORM,
                    PipelineStageORM,
                    ResumeFileORM,
                )
                .join(ApplicantORM, ApplicantORM.id == ApplicationORM.applicant_id)
                .join(JobORM, JobORM.id == ApplicationORM.job_id)
                .join(PipelineStageORM, PipelineStageORM.id == ApplicationORM.current_stage_id)
                .join(ResumeFileORM, ResumeFileORM.id == ApplicationORM.resume_file_id)
                .where(ApplicationORM.id == application_id)
            ).first()
            if row is None:
                return None

            app, applicant, job, stage, resume = row

            job_stages = session.scalars(
                select(PipelineStageORM)
                .where(
                    PipelineStageORM.job_id == job.id,
                    PipelineStageORM.is_archived.is_(False),
                )
                .order_by(PipelineStageORM.position.asc())
            ).all()

            all_stages_map = {
                s.id: s
                for s in session.scalars(
                    select(PipelineStageORM).where(PipelineStageORM.job_id == job.id)
                ).all()
            }

            tags = [
                {
                    "id": t.id,
                    "name": t.name,
                    "slug": t.slug,
                    "color_hex": t.color_hex,
                }
                for t in session.scalars(
                    select(TagORM)
                    .join(ApplicationTagORM, ApplicationTagORM.tag_id == TagORM.id)
                    .where(ApplicationTagORM.application_id == app.id)
                    .order_by(TagORM.name.asc())
                ).all()
            ]

            notes = [
                {
                    "id": n.id,
                    "applicant_id": n.applicant_id,
                    "application_id": n.application_id,
                    "author_name": n.author_name,
                    "body": n.body,
                    "is_pinned": n.is_pinned,
                    "edited_at": n.edited_at.isoformat() if n.edited_at else None,
                    "created_at": n.created_at.isoformat(),
                }
                for n in session.scalars(
                    select(NoteORM)
                    .where(
                        NoteORM.applicant_id == applicant.id,
                        NoteORM.deleted_at.is_(None),
                        or_(
                            NoteORM.application_id == app.id,
                            NoteORM.application_id.is_(None),
                        ),
                    )
                    .order_by(desc(NoteORM.is_pinned), desc(NoteORM.created_at))
                ).all()
            ]

            transitions = [
                {
                    "id": tr.id,
                    "from_stage_id": tr.from_stage_id,
                    "from_stage_name": (
                        all_stages_map[tr.from_stage_id].name
                        if tr.from_stage_id and tr.from_stage_id in all_stages_map
                        else None
                    ),
                    "to_stage_id": tr.to_stage_id,
                    "to_stage_name": (
                        all_stages_map[tr.to_stage_id].name
                        if tr.to_stage_id in all_stages_map
                        else "Unknown"
                    ),
                    "actor_name": tr.actor_name,
                    "reason": tr.reason,
                    "transitioned_at": tr.transitioned_at.isoformat(),
                }
                for tr in session.scalars(
                    select(StageTransitionORM)
                    .where(StageTransitionORM.application_id == app.id)
                    .order_by(desc(StageTransitionORM.transitioned_at), desc(StageTransitionORM.id))
                ).all()
            ]

            email_logs = [
                {
                    "id": em.id,
                    "application_id": em.application_id,
                    "applicant_id": em.applicant_id,
                    "transition_id": em.transition_id,
                    "recipient_email": em.recipient_email,
                    "subject": em.subject,
                    "body_text": em.body_text,
                    "template_key": em.template_key,
                    "trigger_type": em.trigger_type,
                    "delivery_status": em.delivery_status,
                    "actor_name": em.actor_name,
                    "created_at": em.created_at.isoformat(),
                }
                for em in session.scalars(
                    select(EmailLogORM)
                    .where(EmailLogORM.application_id == app.id)
                    .order_by(desc(EmailLogORM.created_at))
                ).all()
            ]

            other_apps_rows = session.execute(
                select(ApplicationORM, JobORM, PipelineStageORM)
                .join(JobORM, JobORM.id == ApplicationORM.job_id)
                .join(PipelineStageORM, PipelineStageORM.id == ApplicationORM.current_stage_id)
                .where(
                    ApplicationORM.applicant_id == applicant.id,
                    ApplicationORM.id != app.id,
                )
                .order_by(desc(ApplicationORM.applied_at))
            ).all()

            other_applications = [
                {
                    "id": o_app.id,
                    "job_id": o_job.id,
                    "job_title": o_job.title,
                    "stage_name": o_stage.name,
                    "status": o_app.status,
                    "applied_at": o_app.applied_at.isoformat(),
                }
                for o_app, o_job, o_stage in other_apps_rows
            ]

            return {
                "id": app.id,
                "status": app.status,
                "version": app.version,
                "source": app.source,
                "cover_letter": app.cover_letter,
                "applied_at": app.applied_at.isoformat(),
                "stage_entered_at": app.stage_entered_at.isoformat(),
                "archived_at": app.archived_at.isoformat() if app.archived_at else None,
                "applicant": {
                    "id": applicant.id,
                    "full_name": applicant.full_name,
                    "email": applicant.email_raw,
                    "phone": applicant.phone_raw,
                    "phone_e164": applicant.phone_e164,
                },
                "job": {
                    "id": job.id,
                    "title": job.title,
                    "department": job.department,
                    "status": job.status,
                },
                "current_stage": {
                    "id": stage.id,
                    "name": stage.name,
                    "slug": stage.slug,
                    "position": stage.position,
                    "stage_type": stage.stage_type,
                    "is_terminal": stage.is_terminal,
                    "auto_email_template": stage.auto_email_template,
                },
                "job_stages": [
                    {
                        "id": s.id,
                        "job_id": s.job_id,
                        "name": s.name,
                        "slug": s.slug,
                        "position": s.position,
                        "stage_type": s.stage_type,
                        "is_terminal": s.is_terminal,
                        "is_archived": s.is_archived,
                        "auto_email_template": s.auto_email_template,
                    }
                    for s in job_stages
                ],
                "resume": {
                    "id": resume.id,
                    "original_filename": resume.original_filename,
                    "mime_type": resume.mime_type,
                    "size_bytes": resume.size_bytes,
                },
                "tags": tags,
                "notes": notes,
                "transitions": transitions,
                "email_logs": email_logs,
                "other_applications": other_applications,
            }
