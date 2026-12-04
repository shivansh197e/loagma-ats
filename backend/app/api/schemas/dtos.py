from __future__ import annotations

from pydantic import BaseModel, Field


class CreateJobRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    department: str = Field(..., min_length=2, max_length=80)
    description: str = Field(default="", max_length=2000)


class CreateStageRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    stage_type: str = Field(default="ACTIVE")
    is_terminal: bool = False
    position: int | None = None
    auto_email_template: str | None = None


class ReorderStagesRequest(BaseModel):
    ordered_stage_ids: list[str] = Field(..., min_length=1)


class MoveStageRequest(BaseModel):
    to_stage_id: str
    expected_version: int = Field(..., ge=1)
    reason: str | None = None
    log_simulated_email: bool = True


class ArchiveApplicationRequest(BaseModel):
    archived: bool
    expected_version: int = Field(..., ge=1)


class CreateNoteRequest(BaseModel):
    body: str = Field(..., min_length=1, max_length=4000)
    applicant_wide: bool = False
    is_pinned: bool = False


class UpdateNoteRequest(BaseModel):
    body: str | None = Field(default=None, max_length=4000)
    is_pinned: bool | None = None


class CreateTagRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=64)
    color_hex: str = Field(default="#4F46E5", max_length=16)


class SendEmailRequest(BaseModel):
    subject: str = Field(..., min_length=1, max_length=255)
    body_text: str = Field(..., min_length=1, max_length=8000)
