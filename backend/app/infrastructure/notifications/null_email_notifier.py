from __future__ import annotations

from typing import Any

from app.infrastructure.notifications.base_notifier import (
    BaseNotificationHandler,
    EmailDraft,
)


class NullEmailNotifier(BaseNotificationHandler):
    """Null Object notification handler for silent stage transitions."""

    def _should_notify(self, event: Any) -> bool:
        return False

    def _format_message(self, event: Any) -> EmailDraft | None:
        return None

    def _dispatch(self, draft: EmailDraft) -> None:
        return None
