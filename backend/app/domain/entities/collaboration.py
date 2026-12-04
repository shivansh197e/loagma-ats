from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime


@dataclass
class StageTransition:
    id: str
    application_id: str
    from_stage_id: str | None
    to_stage_id: str
    actor_name: str
    reason: str | None
    transitioned_at: datetime


@dataclass
class Note:
    id: str
    applicant_id: str
    application_id: str | None
    author_name: str
    body: str
    is_pinned: bool
    created_at: datetime
    edited_at: datetime | None = None
    deleted_at: datetime | None = None


@dataclass
class Tag:
    id: str
    name: str
    slug: str
    color_hex: str
    created_at: datetime


@dataclass
class EmailLog:
    id: str
    application_id: str
    applicant_id: str
    transition_id: str | None
    recipient_email: str
    subject: str
    body_text: str
    template_key: str
    trigger_type: str
    delivery_status: str
    actor_name: str
    created_at: datetime


@dataclass
class ResumeFile:
    id: str
    sha256_hex: str
    original_filename: str
    mime_type: str
    size_bytes: int
    storage_backend: str
    storage_key: str
    extracted_text: str
    created_at: datetime


@dataclass
class StoredFileMeta:
    sha256_hex: str
    original_filename: str
    mime_type: str
    size_bytes: int
    storage_backend: str
    storage_key: str
    extracted_text: str


@dataclass
class ResumePreview:
    resume_file_id: str
    filename: str
    mime_type: str
    size_bytes: int
    content: bytes
