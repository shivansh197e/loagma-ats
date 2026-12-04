from __future__ import annotations

from datetime import datetime, timezone
import re
from typing import Any

from sqlalchemy import and_, asc, desc, exists, func, literal, or_, select, text, update
from sqlalchemy.exc import IntegrityError, OperationalError

from app.domain.builders.query_builder import QuerySpec
from app.domain.entities.applicant import Applicant
from app.domain.entities.application import Application
from app.domain.entities.collaboration import ResumeFile, StageTransition
from app.domain.entities.stage import StageType
from app.domain.exceptions import DuplicateApplicationError, NotFoundError, OptimisticLockError
from app.domain.state.application_state import status_for_stage_type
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
from app.infrastructure.db.repositories.sql_audit_repo import _escape_like

_FTS_TOKEN_RE = re.compile(r"[A-Za-z0-9]+")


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


def _stage_dict(s: PipelineStageORM) -> dict[str, Any]:
    return {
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


def _get_or_create_unique(session, model, column, value, build_fn):
    existing = session.scalars(select(model).where(column == value)).first()
    if existing is not None:
        return existing
    row = build_fn()
    try:
        with session.begin_nested():
            session.add(row)
            session.flush()
        return row
    except IntegrityError:
        existing = session.scalars(select(model).where(column == value)).first()
        assert existing is not None
        return existing


def upsert_application_fts(
    session,
    *,
    application_id: str,
    full_name: str,
    email: str,
    phone_raw: str,
    phone_e164: str,
    cover_letter: str | None,
    extracted_text: str,
) -> None:
    """Keep SQLite FTS5 inverted index synchronized for an application row."""
    digits_tail = phone_e164[-10:] if len(phone_e164) >= 10 else phone_e164
    phone_doc = f"{phone_raw} {phone_e164} {digits_tail}".strip()
    session.execute(
        text("DELETE FROM application_search_fts WHERE application_id = :app_id"),
        {"app_id": application_id},
    )
    session.execute(
        text(
            "INSERT INTO application_search_fts "
            "(application_id, full_name, email, phone, cover_letter, extracted_text) "
            "VALUES (:app_id, :full_name, :email, :phone, :cover_letter, :extracted_text)"
        ),
        {
            "app_id": application_id,
            "full_name": full_name,
            "email": email,
            "phone": phone_doc,
            "cover_letter": cover_letter or "",
            "extracted_text": extracted_text,
        },
    )


class SqlApplicationRepository:
    """Implements ApplicationReadRepository, ApplicationWriteRepository, and ResumeFileRepository."""

    def __init__(self, db: DatabaseSessionFactory) -> None:
        self._db = db

    def has_active_application(self, email_normalized: str, job_id: str) -> bool:
        with self._db.session_scope() as session:
            return bool(
                session.scalar(
                    select(
                        exists().where(
                            ApplicantORM.id == ApplicationORM.applicant_id,
                            ApplicantORM.email_normalized == email_normalized,
                            ApplicationORM.job_id == job_id,
                            ApplicationORM.status.notin_(["WITHDRAWN", "ARCHIVED"]),
                        )
                    )
                )
            )

    def get_by_id(self, application_id: str) -> Application | None:
        with self._db.session_scope() as session:
            row = session.get(ApplicationORM, application_id)
            return _to_domain_application(row) if row else None

    def get_notification_context(self, application_id: str) -> dict[str, Any] | None:
        with self._db.session_scope() as session:
            row = session.execute(
                select(
                    ApplicantORM.id,
                    ApplicantORM.full_name,
                    ApplicantORM.email_raw,
                    JobORM.id,
                    JobORM.title,
                )
                .select_from(ApplicationORM)
                .join(ApplicantORM, ApplicantORM.id == ApplicationORM.applicant_id)
                .join(JobORM, JobORM.id == ApplicationORM.job_id)
                .where(ApplicationORM.id == application_id)
            ).first()
            if row is None:
                return None
            return {
                "applicant_id": row[0],
                "full_name": row[1],
                "email": row[2],
                "job_id": row[3],
                "job_title": row[4],
            }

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
            existing_app_user = _get_or_create_unique(
                session,
                ApplicantORM,
                ApplicantORM.email_normalized,
                applicant.email_normalized,
                lambda: ApplicantORM(
                    id=applicant.id,
                    email_normalized=applicant.email_normalized,
                    email_raw=applicant.email_raw,
                    full_name=applicant.full_name,
                    phone_e164=applicant.phone_e164,
                    phone_raw=applicant.phone_raw,
                    created_at=applicant.created_at,
                ),
            )
            existing_resume = _get_or_create_unique(
                session,
                ResumeFileORM,
                ResumeFileORM.sha256_hex,
                resume_file.sha256_hex,
                lambda: ResumeFileORM(
                    id=resume_file.id,
                    sha256_hex=resume_file.sha256_hex,
                    original_filename=resume_file.original_filename,
                    mime_type=resume_file.mime_type,
                    size_bytes=resume_file.size_bytes,
                    storage_backend=resume_file.storage_backend,
                    storage_key=resume_file.storage_key,
                    extracted_text=resume_file.extracted_text,
                    created_at=resume_file.created_at,
                ),
            )

            app_row = ApplicationORM(
                id=application.id,
                job_id=application.job_id,
                applicant_id=existing_app_user.id,
                current_stage_id=application.current_stage_id,
                resume_file_id=existing_resume.id,
                cover_letter=application.cover_letter.raw_value(),
                source=application.source,
                status=application.status,
                version=application.version,
                applied_at=application.applied_at,
                stage_entered_at=application.stage_entered_at,
                archived_at=application.archived_at,
            )
            try:
                with session.begin_nested():
                    session.add(app_row)
                    session.flush()
            except IntegrityError as exc:
                err_msg = str(exc).lower()
                if "uq_applications_active_applicant_job" in err_msg or (
                    "applicant_id" in err_msg and "job_id" in err_msg
                ) or "unique constraint" in err_msg:
                    raise DuplicateApplicationError(
                        "An active application with this email already exists for this job."
                    ) from exc
                raise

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
            if self._db.is_sqlite:
                upsert_application_fts(
                    session,
                    application_id=app_row.id,
                    full_name=existing_app_user.full_name,
                    email=existing_app_user.email_raw,
                    phone_raw=existing_app_user.phone_raw,
                    phone_e164=existing_app_user.phone_e164,
                    cover_letter=app_row.cover_letter,
                    extracted_text=existing_resume.extracted_text,
                )
            session.flush()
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
            new_status = (
                "ARCHIVED"
                if archived
                else status_for_stage_type(StageType(stage.stage_type))
            )
            archived_at = datetime.now(timezone.utc) if archived else None

            try:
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
            except IntegrityError as exc:
                raise DuplicateApplicationError(
                    "Cannot restore: another active application already exists for this applicant and job."
                ) from exc
            if result.rowcount != 1:
                raise OptimisticLockError()
        detail = self.get_detail(application_id)
        assert detail is not None
        return detail

    def _build_search_filter(self, session, search_text: str):
        escaped = _escape_like(search_text.lower())
        pattern = f"%{escaped}%"
        like_filter = or_(
            func.lower(ApplicantORM.full_name).like(pattern, escape="\\"),
            func.lower(ApplicantORM.email_normalized).like(pattern, escape="\\"),
            func.lower(ApplicantORM.phone_raw).like(pattern, escape="\\"),
            func.lower(ApplicantORM.phone_e164).like(pattern, escape="\\"),
            func.lower(func.coalesce(ApplicationORM.cover_letter, "")).like(pattern, escape="\\"),
            func.lower(ResumeFileORM.extracted_text).like(pattern, escape="\\"),
        )
        if not self._db.is_sqlite:
            return like_filter

        # Use FTS5 inverted index when query consists of clean alphanumeric tokens (min 2 chars)
        tokens = _FTS_TOKEN_RE.findall(search_text)
        if tokens and all(len(t) >= 2 for t in tokens) and "%" not in search_text and "_" not in search_text:
            fts_query = " ".join(f'"{t}"*' for t in tokens)
            try:
                matched_ids = [
                    r[0]
                    for r in session.execute(
                        text(
                            "SELECT application_id FROM application_search_fts "
                            "WHERE application_search_fts MATCH :q"
                        ),
                        {"q": fts_query},
                    ).all()
                ]
                return ApplicationORM.id.in_(matched_ids) if matched_ids else literal(False)
            except OperationalError:
                return like_filter
        return like_filter

    def search(self, spec: QuerySpec) -> dict[str, Any]:
        with self._db.session_scope() as session:
            has_cl_expr = (
                func.length(func.trim(func.coalesce(ApplicationORM.cover_letter, ""))) > 0
            ).label("has_cover_letter")

            base_stmt = (
                select(
                    ApplicationORM,
                    ApplicantORM,
                    JobORM,
                    PipelineStageORM,
                    ResumeFileORM.id.label("resume_id"),
                    ResumeFileORM.original_filename.label("resume_filename"),
                    has_cl_expr,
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
                filters.append(self._build_search_filter(session, spec.search_text))
            if spec.tag_ids:
                if spec.tag_mode == "AND":
                    subq = (
                        select(ApplicationTagORM.application_id)
                        .where(ApplicationTagORM.tag_id.in_(spec.tag_ids))
                        .group_by(ApplicationTagORM.application_id)
                        .having(
                            func.count(func.distinct(ApplicationTagORM.tag_id))
                            == len(set(spec.tag_ids))
                        )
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

            count_stmt = (
                select(func.count(ApplicationORM.id))
                .select_from(ApplicationORM)
                .join(ApplicantORM, ApplicantORM.id == ApplicationORM.applicant_id)
                .join(ResumeFileORM, ResumeFileORM.id == ApplicationORM.resume_file_id)
            )
            if where_clause is not None:
                count_stmt = count_stmt.where(where_clause)
            total = session.scalar(count_stmt) or 0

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
            applicant_ids = list({r[1].id for r in rows})

            tags_by_app: dict[str, list[dict[str, Any]]] = {}
            wide_counts: dict[str, int] = {}
            app_counts: dict[str, int] = {}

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

                note_rows = session.execute(
                    select(
                        NoteORM.applicant_id,
                        NoteORM.application_id,
                        func.count(NoteORM.id),
                    )
                    .where(
                        NoteORM.deleted_at.is_(None),
                        NoteORM.applicant_id.in_(applicant_ids),
                    )
                    .group_by(NoteORM.applicant_id, NoteORM.application_id)
                ).all()
                for n_applicant_id, n_app_id, cnt in note_rows:
                    if n_app_id is None:
                        wide_counts[n_applicant_id] = wide_counts.get(n_applicant_id, 0) + cnt
                    else:
                        app_counts[n_app_id] = app_counts.get(n_app_id, 0) + cnt

            items = []
            for app, applicant, job, stage, resume_id, resume_filename, has_cl in rows:
                note_count = wide_counts.get(applicant.id, 0) + app_counts.get(app.id, 0)
                items.append(
                    {
                        "stage_entered_at": app.stage_entered_at.isoformat(),
                        "is_terminal": stage.is_terminal,
                        "tags": tags_by_app.get(app.id, []),
                        "note_count": note_count,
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
                            "resume_file_id": resume_id,
                            "resume_filename": resume_filename,
                            "has_cover_letter": bool(has_cl),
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

            all_job_stages = session.scalars(
                select(PipelineStageORM)
                .where(PipelineStageORM.job_id == job.id)
                .order_by(PipelineStageORM.position.asc())
            ).all()
            job_stages = [s for s in all_job_stages if not s.is_archived]
            all_stages_map = {s.id: s for s in all_job_stages}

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
                "current_stage": _stage_dict(stage),
                "job_stages": [_stage_dict(s) for s in job_stages],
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
