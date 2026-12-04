from __future__ import annotations

from datetime import datetime
import re
from urllib.parse import quote

from fastapi import APIRouter, Depends, Query, Response

from app.api.dependencies import get_admin_actor, get_facade
from app.api.schemas.dtos import ArchiveApplicationRequest, MoveStageRequest
from app.application.facade.ats_facade import ApplicationAdminFacade

router = APIRouter(tags=["Applications & Resumes"])

_ASCII_FILENAME_SAFE_RE = re.compile(r"[^A-Za-z0-9._ -]+")


def _safe_ascii_filename(filename: str) -> str:
    cleaned = _ASCII_FILENAME_SAFE_RE.sub("_", filename).strip(" .")
    return cleaned[:180] or "resume.pdf"


@router.get("/applications")
def search_applications(
    q: str | None = None,
    job_id: str | None = None,
    stage_id: str | None = None,
    status: str | None = None,
    tags: list[str] | None = Query(default=None),
    tag_mode: str = Query(default="OR", pattern="^(AND|OR|and|or)$"),
    applied_from: datetime | None = None,
    applied_to: datetime | None = None,
    include_archived: bool = False,
    sort: str = "applied_at",
    order: str = "desc",
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    return facade.search_applications(
        q=q,
        job_id=job_id,
        stage_id=stage_id,
        status=status,
        tags=tags,
        tag_mode=tag_mode,
        applied_from=applied_from,
        applied_to=applied_to,
        include_archived=include_archived,
        sort=sort,
        order=order,
        limit=limit,
        offset=offset,
    )


@router.get("/applications/{application_id}")
def get_application_detail(
    application_id: str,
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    return facade.get_application_detail(application_id)


@router.patch("/applications/{application_id}/stage")
def move_application_stage(
    application_id: str,
    body: MoveStageRequest,
    facade: ApplicationAdminFacade = Depends(get_facade),
    actor: str = Depends(get_admin_actor),
):
    return facade.move_application_stage(
        application_id=application_id,
        to_stage_id=body.to_stage_id,
        expected_version=body.expected_version,
        reason=body.reason,
        log_simulated_email=body.log_simulated_email,
        actor_name=actor,
    )


@router.post("/applications/{application_id}/stage/undo")
def undo_last_stage_move(
    application_id: str,
    facade: ApplicationAdminFacade = Depends(get_facade),
    actor: str = Depends(get_admin_actor),
):
    return facade.undo_last_stage_move(application_id=application_id, actor_name=actor)


@router.patch("/applications/{application_id}/archive")
def archive_or_restore_application(
    application_id: str,
    body: ArchiveApplicationRequest,
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    return facade.archive_or_restore(
        application_id=application_id,
        archived=body.archived,
        expected_version=body.expected_version,
    )


@router.get("/resumes/{resume_file_id}/download")
def download_resume(
    resume_file_id: str,
    disposition: str = Query(default="inline", pattern="^(inline|attachment)$"),
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    preview = facade.get_resume_preview(resume_file_id)
    ascii_name = _safe_ascii_filename(preview.filename)
    utf8_name = quote(preview.filename, safe="")
    return Response(
        content=preview.content,
        media_type=preview.mime_type,
        headers={
            "Content-Disposition": (
                f"{disposition}; filename=\"{ascii_name}\"; filename*=UTF-8''{utf8_name}"
            ),
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
        },
    )
