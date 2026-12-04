from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
import re

from app.domain.entities.applicant import normalize_email
from app.domain.exceptions import DuplicateApplicationError, ValidationDomainError


@dataclass
class IntakePayload:
    job_id: str
    full_name: str
    email: str
    phone: str
    resume_filename: str
    resume_bytes: bytes
    cover_letter: str | None = None
    source: str = "loagma_careers"


class IntakeValidationHandler(ABC):
    """Chain of Responsibility base handler for public intake validation."""

    def __init__(self) -> None:
        self._next: IntakeValidationHandler | None = None

    def set_next(self, handler: IntakeValidationHandler) -> IntakeValidationHandler:
        self._next = handler
        return handler

    def handle(self, payload: IntakePayload) -> None:
        self._validate(payload)
        if self._next is not None:
            self._next.handle(payload)

    @abstractmethod
    def _validate(self, payload: IntakePayload) -> None:
        ...


_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class RequiredFieldsValidator(IntakeValidationHandler):
    def _validate(self, payload: IntakePayload) -> None:
        if not payload.job_id.strip():
            raise ValidationDomainError("Please select a job to apply for.")
        if len(payload.full_name.strip()) < 2:
            raise ValidationDomainError("Full name must be at least 2 characters.")
        if not _EMAIL_RE.match(payload.email.strip()):
            raise ValidationDomainError("Please enter a valid email address.")
        digits = re.sub(r"\D", "", payload.phone)
        if len(digits) < 7:
            raise ValidationDomainError("Please enter a valid phone number.")


class ResumeFormatValidator(IntakeValidationHandler):
    def __init__(self, max_bytes: int = 10 * 1024 * 1024) -> None:
        super().__init__()
        self._max_bytes = max_bytes

    def _validate(self, payload: IntakePayload) -> None:
        if not payload.resume_bytes:
            raise ValidationDomainError("Resume PDF file is empty.")
        if len(payload.resume_bytes) > self._max_bytes:
            raise ValidationDomainError("Resume PDF exceeds the 10 MB size limit.")
        if not payload.resume_bytes.startswith(b"%PDF-"):
            raise ValidationDomainError(
                "Only valid PDF resumes are accepted (missing %PDF- signature)."
            )


class DuplicateApplicationValidator(IntakeValidationHandler):
    def __init__(self, check_active_duplicate) -> None:
        super().__init__()
        self._check_active_duplicate = check_active_duplicate

    def _validate(self, payload: IntakePayload) -> None:
        email_norm = normalize_email(payload.email)
        if self._check_active_duplicate(email_norm, payload.job_id):
            raise DuplicateApplicationError(
                "An active application with this email already exists for this job."
            )
