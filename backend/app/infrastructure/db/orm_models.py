from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
    text,
)
from sqlalchemy.orm import Mapped, mapped_column

from app.infrastructure.db.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class JobORM(Base):
    __tablename__ = "jobs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    slug: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    title: Mapped[str] = mapped_column(String(160), nullable=False)
    department: Mapped[str] = mapped_column(String(80), nullable=False)
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="OPEN")
    description: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )

    __table_args__ = (
        CheckConstraint(
            "status IN ('OPEN', 'PAUSED', 'CLOSED', 'ARCHIVED')",
            name="ck_jobs_status",
        ),
        Index("ix_jobs_status_dept", "status", "department"),
    )


class PipelineStageORM(Base):
    __tablename__ = "pipeline_stages"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    job_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("jobs.id", ondelete="RESTRICT"), nullable=False
    )
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    slug: Mapped[str] = mapped_column(String(120), nullable=False)
    position: Mapped[int] = mapped_column(Integer, nullable=False)
    stage_type: Mapped[str] = mapped_column(String(24), nullable=False)
    is_terminal: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_archived: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    auto_email_template: Mapped[str | None] = mapped_column(String(80), nullable=True)

    __table_args__ = (
        CheckConstraint("position >= 0", name="ck_stages_position_nonneg"),
        CheckConstraint(
            "stage_type IN ('APPLIED', 'ACTIVE', 'HIRED', 'REJECTED', 'WITHDRAWN')",
            name="ck_stages_type",
        ),
        UniqueConstraint("job_id", "id", name="uq_pipeline_stages_job_id"),
        UniqueConstraint("job_id", "slug", name="uq_pipeline_stages_job_slug"),
        Index(
            "uq_pipeline_stages_active_position",
            "job_id",
            "position",
            unique=True,
            sqlite_where=text("is_archived = 0"),
            postgresql_where=text("is_archived = FALSE"),
        ),
    )


class ApplicantORM(Base):
    __tablename__ = "applicants"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    email_normalized: Mapped[str] = mapped_column(String(255), unique=True, nullable=False)
    email_raw: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[str] = mapped_column(String(180), nullable=False)
    phone_e164: Mapped[str] = mapped_column(String(32), nullable=False)
    phone_raw: Mapped[str] = mapped_column(String(64), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )

    __table_args__ = (Index("ix_applicants_phone", "phone_e164"),)


class ResumeFileORM(Base):
    __tablename__ = "resume_files"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    sha256_hex: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    original_filename: Mapped[str] = mapped_column(String(255), nullable=False)
    mime_type: Mapped[str] = mapped_column(String(80), nullable=False)
    size_bytes: Mapped[int] = mapped_column(Integer, nullable=False)
    storage_backend: Mapped[str] = mapped_column(String(32), nullable=False, default="local_fs")
    storage_key: Mapped[str] = mapped_column(String(255), nullable=False)
    extracted_text: Mapped[str] = mapped_column(Text, nullable=False, default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )

    __table_args__ = (
        CheckConstraint("size_bytes <= 10485760", name="ck_resume_max_bytes"),
    )


class ApplicationORM(Base):
    __tablename__ = "applications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    job_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("jobs.id", ondelete="RESTRICT"), nullable=False
    )
    applicant_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("applicants.id", ondelete="RESTRICT"), nullable=False
    )
    current_stage_id: Mapped[str] = mapped_column(String(36), nullable=False)
    resume_file_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("resume_files.id", ondelete="RESTRICT"), nullable=False
    )
    cover_letter: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(String(64), nullable=False, default="loagma_careers")
    status: Mapped[str] = mapped_column(String(24), nullable=False, default="ACTIVE")
    version: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    applied_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    stage_entered_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )
    archived_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    __table_args__ = (
        CheckConstraint("version >= 1", name="ck_applications_version_pos"),
        CheckConstraint(
            "status IN ('ACTIVE', 'HIRED', 'REJECTED', 'WITHDRAWN', 'ARCHIVED')",
            name="ck_applications_status",
        ),
        ForeignKeyConstraint(
            ["job_id", "current_stage_id"],
            ["pipeline_stages.job_id", "pipeline_stages.id"],
            name="fk_applications_job_stage",
            ondelete="RESTRICT",
        ),
        Index(
            "uq_applications_active_applicant_job",
            "applicant_id",
            "job_id",
            unique=True,
            sqlite_where=text("status NOT IN ('WITHDRAWN', 'ARCHIVED')"),
            postgresql_where=text("status NOT IN ('WITHDRAWN', 'ARCHIVED')"),
        ),
        Index("ix_applications_job_stage_applied", "job_id", "current_stage_id", "applied_at", "id"),
        Index("ix_applications_status_applied", "status", "applied_at", "id"),
        Index(
            "ix_applications_job_stage_active_applied",
            "job_id",
            "current_stage_id",
            "applied_at",
            "id",
            sqlite_where=text("archived_at IS NULL"),
            postgresql_where=text("archived_at IS NULL"),
        ),
        Index(
            "ix_applications_job_stage_entered",
            "job_id",
            "stage_entered_at",
            "id",
            sqlite_where=text("archived_at IS NULL"),
            postgresql_where=text("archived_at IS NULL"),
        ),
        Index("ix_applications_applicant_applied", "applicant_id", "applied_at"),
    )


class StageTransitionORM(Base):
    __tablename__ = "stage_transitions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    application_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("applications.id", ondelete="CASCADE"), nullable=False
    )
    from_stage_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("pipeline_stages.id", ondelete="RESTRICT"), nullable=True
    )
    to_stage_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("pipeline_stages.id", ondelete="RESTRICT"), nullable=False
    )
    actor_name: Mapped[str] = mapped_column(String(120), nullable=False)
    reason: Mapped[str | None] = mapped_column(Text, nullable=True)
    transitioned_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )

    __table_args__ = (
        CheckConstraint(
            "from_stage_id IS NULL OR from_stage_id != to_stage_id",
            name="ck_transitions_distinct_stages",
        ),
        Index("ix_transitions_app_time", "application_id", "transitioned_at", "id"),
        Index("ix_transitions_from_stage", "from_stage_id"),
        Index("ix_transitions_to_stage", "to_stage_id"),
    )


class NoteORM(Base):
    __tablename__ = "notes"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    applicant_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("applicants.id", ondelete="CASCADE"), nullable=False
    )
    application_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("applications.id", ondelete="CASCADE"), nullable=True
    )
    author_name: Mapped[str] = mapped_column(String(120), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    is_pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    edited_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )

    __table_args__ = (
        Index(
            "ix_notes_applicant_active",
            "applicant_id",
            "is_pinned",
            "created_at",
            sqlite_where=text("deleted_at IS NULL"),
            postgresql_where=text("deleted_at IS NULL"),
        ),
    )


class TagORM(Base):
    __tablename__ = "tags"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    name: Mapped[str] = mapped_column(String(64), nullable=False)
    slug: Mapped[str] = mapped_column(String(80), unique=True, nullable=False)
    color_hex: Mapped[str] = mapped_column(String(16), nullable=False, default="#4F46E5")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )


class ApplicationTagORM(Base):
    __tablename__ = "application_tags"

    application_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("applications.id", ondelete="CASCADE"), primary_key=True
    )
    tag_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("tags.id", ondelete="CASCADE"), primary_key=True
    )
    tagged_by: Mapped[str] = mapped_column(String(120), nullable=False)
    tagged_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )

    __table_args__ = (Index("ix_application_tags_tag_app", "tag_id", "application_id"),)


class EmailLogORM(Base):
    __tablename__ = "email_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    application_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("applications.id", ondelete="CASCADE"), nullable=False
    )
    applicant_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("applicants.id", ondelete="CASCADE"), nullable=False
    )
    transition_id: Mapped[str | None] = mapped_column(
        String(36), ForeignKey("stage_transitions.id", ondelete="SET NULL"), nullable=True
    )
    recipient_email: Mapped[str] = mapped_column(String(255), nullable=False)
    subject: Mapped[str] = mapped_column(String(255), nullable=False)
    body_text: Mapped[str] = mapped_column(Text, nullable=False)
    template_key: Mapped[str] = mapped_column(String(80), nullable=False)
    trigger_type: Mapped[str] = mapped_column(String(40), nullable=False)
    delivery_status: Mapped[str] = mapped_column(
        String(40), nullable=False, default="SIMULATED_LOGGED"
    )
    actor_name: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), nullable=False, default=utcnow
    )

    __table_args__ = (
        Index("ix_email_logs_app_created", "application_id", "created_at"),
        Index("ix_email_logs_created", "created_at"),
    )
