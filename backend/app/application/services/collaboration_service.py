from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from app.application.events.domain_events import NoteAddedEvent
from app.application.events.event_bus import InMemoryEventBus
from app.domain.entities.collaboration import Note
from app.domain.exceptions import NotFoundError, ValidationDomainError
from app.domain.ids import new_uuid7
from app.domain.ports.notifier_port import EmailChannelPort
from app.domain.ports.repositories import (
    ApplicationReadRepository,
    CollaborationRepository,
    EmailLogRepository,
)


class CollaborationService:
    """Manages internal team notes, reusable tags, and manual simulated emails."""

    def __init__(
        self,
        *,
        app_read_repo: ApplicationReadRepository,
        collab_repo: CollaborationRepository,
        email_repo: EmailLogRepository,
        email_channel: EmailChannelPort,
        event_bus: InMemoryEventBus,
    ) -> None:
        self._app_read_repo = app_read_repo
        self._collab = collab_repo
        self._email_repo = email_repo
        self._email_channel = email_channel
        self._bus = event_bus

    def create_note(
        self,
        *,
        application_id: str,
        body: str,
        applicant_wide: bool,
        is_pinned: bool,
        actor_name: str,
    ) -> Note:
        if not body or not body.strip():
            raise ValidationDomainError("Note body cannot be empty.")
        app = self._app_read_repo.get_by_id(application_id)
        if app is None:
            raise NotFoundError("Application not found.")
        now = datetime.now(timezone.utc)
        note = Note(
            id=new_uuid7(),
            applicant_id=app.applicant_id,
            application_id=None if applicant_wide else app.id,
            author_name=actor_name,
            body=body.strip(),
            is_pinned=is_pinned,
            created_at=now,
        )
        saved = self._collab.create_note(note)
        self._bus.publish(
            NoteAddedEvent(
                note_id=saved.id,
                application_id=saved.application_id,
                applicant_id=saved.applicant_id,
                author_name=actor_name,
                occurred_at=now,
            )
        )
        return saved

    def update_note(
        self, note_id: str, body: str | None = None, is_pinned: bool | None = None
    ) -> Note:
        if body is not None and not body.strip():
            raise ValidationDomainError("Note body cannot be empty.")
        return self._collab.update_note(
            note_id, body=body.strip() if body else None, is_pinned=is_pinned
        )

    def delete_note(self, note_id: str) -> None:
        self._collab.soft_delete_note(note_id)

    def list_tags(self, query: str | None = None) -> list[dict[str, Any]]:
        return self._collab.list_tags(query=query)

    def create_tag(self, name: str, color_hex: str) -> dict[str, Any]:
        if not name or not name.strip():
            raise ValidationDomainError("Tag name cannot be empty.")
        tag = self._collab.create_tag(name=name.strip(), color_hex=color_hex.strip())
        return {
            "id": tag.id,
            "name": tag.name,
            "slug": tag.slug,
            "color_hex": tag.color_hex,
            "usage_count": 0,
            "created_at": tag.created_at,
        }

    def delete_tag(self, tag_id: str, force: bool = False) -> None:
        self._collab.delete_tag(tag_id, force=force)

    def attach_tag(
        self, application_id: str, tag_id: str, actor_name: str
    ) -> list[dict[str, Any]]:
        return self._collab.attach_tag(application_id, tag_id, actor_name)

    def detach_tag(self, application_id: str, tag_id: str) -> None:
        self._collab.detach_tag(application_id, tag_id)

    def list_email_logs(
        self,
        *,
        application_id: str | None = None,
        trigger_type: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> dict[str, Any]:
        return self._email_repo.list_email_logs(
            application_id=application_id,
            trigger_type=trigger_type,
            limit=limit,
            offset=offset,
        )

    def send_manual_email(
        self,
        *,
        application_id: str,
        subject: str,
        body_text: str,
        actor_name: str,
    ) -> dict[str, Any]:
        if not subject.strip() or not body_text.strip():
            raise ValidationDomainError("Email subject and body are required.")
        detail = self._app_read_repo.get_detail(application_id)
        if detail is None:
            raise NotFoundError("Application not found.")
        return self._email_channel.send_email(
            application_id=application_id,
            applicant_id=detail["applicant"]["id"],
            transition_id=None,
            recipient_email=detail["applicant"]["email"],
            subject=subject.strip(),
            body_text=body_text.strip(),
            template_key="manual_custom",
            trigger_type="MANUAL",
            actor_name=actor_name,
        )
