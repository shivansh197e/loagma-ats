from __future__ import annotations

from dataclasses import asdict

from fastapi import APIRouter, Depends, Query, status

from app.api.dependencies import get_admin_actor, get_facade
from app.api.schemas.dtos import CreateJobRequest, CreateStageRequest, ReorderStagesRequest
from app.application.facade.ats_facade import ApplicationAdminFacade

router = APIRouter(prefix="/jobs", tags=["Jobs & Pipelines"])


@router.get("")
def list_jobs(
    status_filter: str | None = Query(default=None, alias="status"),
    department: str | None = None,
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    return {"items": facade.list_jobs(status=status_filter, department=department)}


@router.post("", status_code=status.HTTP_201_CREATED)
def create_job(
    body: CreateJobRequest,
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    return facade.create_job(body.title, body.department, body.description)


@router.get("/{job_id}/stages")
def list_stages(
    job_id: str,
    include_archived: bool = False,
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    stages = facade.list_stages(job_id, include_archived=include_archived)
    return {"items": [asdict(s) for s in stages]}


@router.post("/{job_id}/stages", status_code=status.HTTP_201_CREATED)
def add_stage(
    job_id: str,
    body: CreateStageRequest,
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    stage = facade.add_stage(
        job_id=job_id,
        name=body.name,
        stage_type=body.stage_type.value,
        is_terminal=body.is_terminal,
        position=body.position,
        auto_email_template=body.auto_email_template,
    )
    return asdict(stage)


@router.put("/{job_id}/stages/reorder")
def reorder_stages(
    job_id: str,
    body: ReorderStagesRequest,
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    stages = facade.reorder_stages(job_id, body.ordered_stage_ids)
    return {"items": [asdict(s) for s in stages]}


@router.delete("/{job_id}/stages/{stage_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_or_archive_stage(
    job_id: str,
    stage_id: str,
    migrate_to_stage_id: str | None = None,
    facade: ApplicationAdminFacade = Depends(get_facade),
    actor: str = Depends(get_admin_actor),
):
    facade.delete_or_archive_stage(job_id, stage_id, migrate_to_stage_id, actor)
