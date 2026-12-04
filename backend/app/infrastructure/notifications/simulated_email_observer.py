from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from app.application.events.domain_events import ApplicationSubmittedEvent, StageChangedEvent
from app.domain.entities.collaboration import EmailLog
from app.domain.ids import new_uuid7
from app.domain.ports.notifier_port import EmailChannelPort
from app.domain.ports.repositories import EmailLogRepository
from app.infrastructure.notifications.base_notifier import (
    BaseNotificationHandler,
    EmailDraft,
)

EMAIL_TEMPLATES: dict[str, tuple[str, str]] = {
    "applied_ack": (
        "Application received for {job_title} at Loagma",
        "Hi {applicant_name},\n\nThanks for applying to {job_title} at Loagma! "
        "Our hiring team has received your application and will review your profile shortly.\n\n"
        "Best,\nLoagma Hiring Team",
    ),
    "take_home_invite": (
        "Next step for {job_title}: Take-Home Assessment — Loagma",
        "Hi {applicant_name},\n\nWe loved reviewing your background for {job_title} and would like to "
        "invite you to complete our practical take-home task. Please reply once ready for the brief.\n\n"
        "Best,\n{actor_name}\nLoagma",
    ),
    "offer_extended": (
        "Offer from Loagma — {job_title}",
        "Hi {applicant_name},\n\nWe are excited to extend an offer for you to join Loagma as {job_title}! "
        "We will follow up with your formal offer letter and onboarding timeline.\n\n"
        "Welcome aboard,\n{actor_name}\nLoagma",
    ),
    "rejection_notice": (
        "Update on your {job_title} application at Loagma",
        "Hi {applicant_name},\n\nThank you for taking the time to apply for {job_title} at Loagma. "
        "At this time, we have decided to move forward with other candidates whose experience aligns more "
        "closely with our current needs.\n\nWishing you the very best,\nLoagma Hiring Team",
    ),
}


class SimulatedEmailObserver(BaseNotificationHandler, EmailChannelPort):
    """Logs simulated lifecycle & manual emails into email_logs (zero SMTP setup)."""

    def __init__(self, email_repo: EmailLogRepository) -> None:
        self._email_repo = email_repo

    def _should_notify(self, event: Any) -> bool:
        if isinstance(event, ApplicationSubmittedEvent):
            return bool(event.template_key)
        if isinstance(event, StageChangedEvent):
            return bool(event.log_simulated_email and not event.is_undo and event.template_key)
        return False

    def _format_message(self, event: Any) -> EmailDraft | None:
        template_key = getattr(event, "template_key", None)
        if not template_key or template_key not in EMAIL_TEMPLATES:
            return None
        subj_tpl, body_tpl = EMAIL_TEMPLATES[template_key]
        ctx = {
            "applicant_name": event.applicant_name,
            "job_title": event.job_title,
            "actor_name": event.actor_name,
        }
        trigger = (
            "APPLICATION_SUBMITTED"
            if isinstance(event, ApplicationSubmittedEvent)
            else f"STAGE_MOVE:{event.to_stage_name}"
        )
        return EmailDraft(
            application_id=event.application_id,
            applicant_id=event.applicant_id,
            transition_id=event.transition_id,
            recipient_email=event.applicant_email,
            subject=subj_tpl.format(**ctx),
            body_text=body_tpl.format(**ctx),
            template_key=template_key,
            trigger_type=trigger,
            actor_name=event.actor_name,
        )

    def _dispatch(self, draft: EmailDraft) -> None:
        self.send_email(
            application_id=draft.application_id,
            applicant_id=draft.applicant_id,
            transition_id=draft.transition_id,
            recipient_email=draft.recipient_email,
            subject=draft.subject,
            body_text=draft.body_text,
            template_key=draft.template_key,
            trigger_type=draft.trigger_type,
            actor_name=draft.actor_name,
        )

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
        log = EmailLog(
            id=new_uuid7(),
            application_id=application_id,
            applicant_id=applicant_id,
            transition_id=transition_id,
            recipient_email=recipient_email,
            subject=subject,
            body_text=body_text,
            template_key=template_key,
            trigger_type=trigger_type,
            delivery_status="SIMULATED_LOGGED",
            actor_name=actor_name,
            created_at=datetime.now(timezone.utc),
        )
        saved = self._email_repo.append_email_log(log)
        return {
            "id": saved.id,
            "application_id": saved.application_id,
            "applicant_id": saved.applicant_id,
            "transition_id": saved.transition_id,
            "recipient_email": saved.recipient_email,
            "subject": saved.subject,
            "body_text": saved.body_text,
            "template_key": saved.template_key,
            "trigger_type": saved.trigger_type,
            "delivery_status": saved.delivery_status,
            "actor_name": saved.actor_name,
            "created_at": saved.created_at.isoformat(),
        }
