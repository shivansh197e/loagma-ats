from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class EmailDraft:
    application_id: str
    applicant_id: str
    transition_id: str | None
    recipient_email: str
    subject: str
    body_text: str
    template_key: str
    trigger_type: str
    actor_name: str


class BaseNotificationHandler(ABC):
    """Template Method skeleton enforcing uniform filtering, rendering, and dispatch."""

    def on_event(self, event: Any) -> None:
        if not self._should_notify(event):
            return
        draft = self._format_message(event)
        if draft is not None:
            self._dispatch(draft)

    @abstractmethod
    def _should_notify(self, event: Any) -> bool:
        ...

    @abstractmethod
    def _format_message(self, event: Any) -> EmailDraft | None:
        ...

    @abstractmethod
    def _dispatch(self, draft: EmailDraft) -> None:
        ...
