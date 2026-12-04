from __future__ import annotations

from pydantic import BaseModel, Field, field_validator

from app.domain.entities.stage import StageType


def _strip_text(value: object) -> object:
    return value.strip() if isinstance(value, str) else value


class CreateJobRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    department: str = Field(..., min_length=2, max_length=80)
    description: str = Field(default="", max_length=2000)

    @field_validator("title", "department", "description", mode="before")
    @classmethod
    def _clean(cls, v: object) -> object:
        return _strip_text(v)


class CreateStageRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    stage_type: StageType = StageType.ACTIVE
    is_terminal: bool = False
    position: int | None = None
    auto_email_template: str | None = None

    @field_validator("name", mode="before")
    @classmethod
    def _clean_name(cls, v: object) -> object:
        return _strip_text(v)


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

    @field_validator("body", mode="before")
    @classmethod
    def _clean_body(cls, v: object) -> object:
        return _strip_text(v)


class UpdateNoteRequest(BaseModel):
    body: str | None = Field(default=None, min_length=1, max_length=4000)
    is_pinned: bool | None = None

    @field_validator("body", mode="before")
    @classmethod
    def _clean_body(cls, v: object) -> object:
        return _strip_text(v)


class CreateTagRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=64)
    color_hex: str = Field(default="#4F46E5", pattern=r"^#[0-9A-Fa-f]{6}$")

    @field_validator("name", "color_hex", mode="before")
    @classmethod
    def _clean_tag(cls, v: object) -> object:
        return _strip_text(v)


class SendEmailRequest(BaseModel):
    subject: str = Field(..., min_length=1, max_length=255)
    body_text: str = Field(..., min_length=1, max_length=8000)

    @field_validator("subject", "body_text", mode="before")
    @classmethod
    def _clean_email(cls, v: object) -> object:
        return _strip_text(v)
