from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, Query, Response, UploadFile, status

from app.api.dependencies import get_facade
from app.application.facade.ats_facade import ApplicationAdminFacade
from app.config.settings import get_settings
from app.domain.exceptions import ValidationDomainError
from app.domain.pipelines.validation_chain import IntakePayload

router = APIRouter(prefix="/public", tags=["Public Intake"])

_CHUNK_BYTES = 65536


@router.post("/applications", status_code=status.HTTP_201_CREATED)
async def submit_public_application(
    job_id: str = Form(..., max_length=64),
    name: str = Form(..., max_length=180),
    email: str = Form(..., max_length=255),
    phone: str = Form(..., max_length=64),
    resume: UploadFile = File(...),
    cover_letter: str | None = Form(default=None, max_length=10000),
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    max_bytes = get_settings().max_resume_bytes
    chunks: list[bytes] = []
    total_bytes = 0
    while True:
        chunk = await resume.read(_CHUNK_BYTES)
        if not chunk:
            break
        total_bytes += len(chunk)
        if total_bytes > max_bytes:
            raise ValidationDomainError("Resume PDF exceeds the 10 MB size limit.")
        chunks.append(chunk)

    payload = IntakePayload(
        job_id=job_id,
        full_name=name,
        email=email,
        phone=phone,
        resume_filename=resume.filename or "resume.pdf",
        resume_bytes=b"".join(chunks),
        cover_letter=cover_letter,
    )
    return facade.submit_public_application(payload, actor_name="Public Careers Form")


@router.get("/sample-resume")
def download_sample_resume(
    name: str = Query(default="Meera Nair", max_length=100),
    role: str = Query(default="Founding Engineer", max_length=100),
    email: str = Query(default="meera.nair@example.in", max_length=255),
    phone: str = Query(default="+91 98860 44123", max_length=64),
    facade: ApplicationAdminFacade = Depends(get_facade),
):
    pdf_bytes = facade.generate_sample_resume(name, role, email, phone)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": 'inline; filename="sample-candidate-resume.pdf"',
            "X-Content-Type-Options": "nosniff",
            "Content-Security-Policy": "default-src 'none'; sandbox",
        },
    )
