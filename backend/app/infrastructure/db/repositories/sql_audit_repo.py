from __future__ import annotations

from typing import Any

from sqlalchemy import desc, func, select

from app.domain.entities.collaboration import EmailLog
from app.infrastructure.db.database import DatabaseSessionFactory
from app.infrastructure.db.orm_models import (
    ApplicantORM,
    ApplicationORM,
    EmailLogORM,
    JobORM,
    PipelineStageORM,
    StageTransitionORM,
)


def _escape_like(value: str) -> str:
    return value.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


class SqlAuditRepository:
    """Implements AuditLogRepository and EmailLogRepository."""

    def __init__(self, db: DatabaseSessionFactory) -> None:
        self._db = db

    def list_transitions(self, application_id: str) -> list[dict[str, Any]]:
        with self._db.session_scope() as session:
            rows = session.scalars(
                select(StageTransitionORM)
                .where(StageTransitionORM.application_id == application_id)
                .order_by(desc(StageTransitionORM.transitioned_at))
            ).all()
            if not rows:
                return []
            used_stage_ids = {r.to_stage_id for r in rows} | {
                r.from_stage_id for r in rows if r.from_stage_id
            }
            stage_names = {
                s.id: s.name
                for s in session.scalars(
                    select(PipelineStageORM).where(PipelineStageORM.id.in_(used_stage_ids))
                ).all()
            }
            return [
                {
                    "id": r.id,
                    "application_id": r.application_id,
                    "from_stage_id": r.from_stage_id,
                    "from_stage_name": stage_names.get(r.from_stage_id) if r.from_stage_id else None,
                    "to_stage_id": r.to_stage_id,
                    "to_stage_name": stage_names.get(r.to_stage_id, "Unknown"),
                    "actor_name": r.actor_name,
                    "reason": r.reason,
                    "transitioned_at": r.transitioned_at.isoformat(),
                }
                for r in rows
            ]

    def append_email_log(self, log: EmailLog) -> EmailLog:
        with self._db.session_scope() as session:
            session.add(
                EmailLogORM(
                    id=log.id,
                    application_id=log.application_id,
                    applicant_id=log.applicant_id,
                    transition_id=log.transition_id,
                    recipient_email=log.recipient_email,
                    subject=log.subject,
                    body_text=log.body_text,
                    template_key=log.template_key,
                    trigger_type=log.trigger_type,
                    delivery_status=log.delivery_status,
                    actor_name=log.actor_name,
                    created_at=log.created_at,
                )
            )
        return log

    def list_email_logs(
        self,
        application_id: str | None = None,
        trigger_type: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> dict[str, Any]:
        with self._db.session_scope() as session:
            stmt = (
                select(EmailLogORM, ApplicantORM.full_name, JobORM.title)
                .join(ApplicantORM, ApplicantORM.id == EmailLogORM.applicant_id)
                .join(ApplicationORM, ApplicationORM.id == EmailLogORM.application_id)
                .join(JobORM, JobORM.id == ApplicationORM.job_id)
            )
            if application_id:
                stmt = stmt.where(EmailLogORM.application_id == application_id)
            if trigger_type:
                stmt = stmt.where(
                    EmailLogORM.trigger_type.like(f"%{_escape_like(trigger_type)}%", escape="\\")
                )

            total = session.scalar(select(func.count()).select_from(stmt.subquery())) or 0
            rows = session.execute(
                stmt.order_by(desc(EmailLogORM.created_at), desc(EmailLogORM.id))
                .limit(max(1, min(limit, 200)))
                .offset(max(0, offset))
            ).all()

            return {
                "items": [
                    {
                        "id": em.id,
                        "application_id": em.application_id,
                        "applicant_id": em.applicant_id,
                        "applicant_name": applicant_name,
                        "job_title": job_title,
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
                    for em, applicant_name, job_title in rows
                ],
                "total": total,
            }
