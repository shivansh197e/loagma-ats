from __future__ import annotations

from typing import Any, Protocol


class NotificationObserver(Protocol):
    """Observer contract subscribed to InMemoryEventBus."""

    def on_event(self, event: Any) -> None:
        ...


class EmailChannelPort(Protocol):
    """Adapter boundary for email delivery (Simulated log vs SES/Resend)."""

    def send_email(
        self,
        *,
        application_id: str,
        applicant_id: str,
        transition_id: str | None,
        recipient_email: str,
        subject: str,
        body_text: str,
        template_key: str,
        trigger_type: str,
        actor_name: str,
    ) -> dict[str, Any]:
        ...
