from __future__ import annotations

from fastapi import APIRouter, Depends, Query, status

from app.api.dependencies import get_admin_actor, get_facade
from app.api.schemas.dtos import SendEmailRequest
from app.application.facade.ats_facade import ApplicationAdminFacade

router = APIRouter(tags=["Simulated Email Outbox"])


@router.get("/email-logs")
def list_email_logs(
    application_id: str | None = None,
    trigger_type: str | None = None,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    return facade.list_email_logs(
        application_id=application_id,
        trigger_type=trigger_type,
        limit=limit,
        offset=offset,
    )


@router.post("/applications/{application_id}/email-logs", status_code=status.HTTP_201_CREATED)
def send_manual_email(
    application_id: str,
    body: SendEmailRequest,
    facade: ApplicationAdminFacade = Depends(get_facade),
    actor: str = Depends(get_admin_actor),
):
    return facade.send_manual_email(
        application_id=application_id,
        subject=body.subject,
        body_text=body.body_text,
        actor_name=actor,
    )
