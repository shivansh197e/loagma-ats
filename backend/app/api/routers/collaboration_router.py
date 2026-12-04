from __future__ import annotations

from dataclasses import asdict

from fastapi import APIRouter, Depends, status

from app.api.dependencies import get_admin_actor, get_facade
from app.api.schemas.dtos import CreateNoteRequest, CreateTagRequest, UpdateNoteRequest
from app.application.facade.ats_facade import ApplicationAdminFacade

router = APIRouter(tags=["Collaboration"])


@router.post("/applications/{application_id}/notes", status_code=status.HTTP_201_CREATED)
def create_note(
    application_id: str,
    body: CreateNoteRequest,
    facade: ApplicationAdminFacade = Depends(get_facade),
    actor: str = Depends(get_admin_actor),
):
    note = facade.create_note(
        application_id=application_id,
        body=body.body,
        applicant_wide=body.applicant_wide,
        is_pinned=body.is_pinned,
        actor_name=actor,
    )
    return asdict(note)


@router.patch("/notes/{note_id}")
def update_note(
    note_id: str,
    body: UpdateNoteRequest,
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    return asdict(facade.update_note(note_id, body=body.body, is_pinned=body.is_pinned))


@router.delete("/notes/{note_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_note(
    note_id: str,
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    facade.delete_note(note_id)


@router.get("/tags")
def list_tags(
    q: str | None = None,
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    return {"items": facade.list_tags(query=q)}


@router.post("/tags", status_code=status.HTTP_201_CREATED)
def create_tag(
    body: CreateTagRequest,
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    return facade.create_tag(body.name, body.color_hex)


@router.delete("/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_tag(
    tag_id: str,
    force: bool = False,
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    facade.delete_tag(tag_id, force=force)


@router.put("/applications/{application_id}/tags/{tag_id}")
def attach_tag(
    application_id: str,
    tag_id: str,
    facade: ApplicationAdminFacade = Depends(get_facade),
    actor: str = Depends(get_admin_actor),
):
    return {"tags": facade.attach_tag(application_id, tag_id, actor_name=actor)}


@router.delete("/applications/{application_id}/tags/{tag_id}", status_code=status.HTTP_204_NO_CONTENT)
def detach_tag(
    application_id: str,
    tag_id: str,
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    facade.detach_tag(application_id, tag_id)
