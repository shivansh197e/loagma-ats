from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class ApplicationSubmittedEvent:
    application_id: str
    applicant_id: str
    applicant_name: str
    applicant_email: str
    job_id: str
    job_title: str
    initial_stage_id: str
    initial_stage_name: str
    transition_id: str
    template_key: str | None
    actor_name: str
    occurred_at: datetime


@dataclass(frozen=True)
class StageChangedEvent:
    application_id: str
    applicant_id: str
    applicant_name: str
    applicant_email: str
    job_id: str
    job_title: str
    from_stage_id: str
    from_stage_name: str
    to_stage_id: str
    to_stage_name: str
    transition_id: str
    template_key: str | None
    reason: str | None
    actor_name: str
    log_simulated_email: bool
    is_undo: bool
    occurred_at: datetime


@dataclass(frozen=True)
class NoteAddedEvent:
    note_id: str
    application_id: str | None
    applicant_id: str
    author_name: str
    occurred_at: datetime
