from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, Response, UploadFile, status

from app.api.dependencies import get_admin_actor, get_facade
from app.application.facade.ats_facade import ApplicationAdminFacade
from app.domain.pipelines.validation_chain import IntakePayload
from app.infrastructure.db.seed import _build_resume_pdf

router = APIRouter(prefix="/public", tags=["Public Intake"])


@router.post("/applications", status_code=status.HTTP_201_CREATED)
async def submit_public_application(
    job_id: str = Form(...),
    name: str = Form(...),
    email: str = Form(...),
    phone: str = Form(...),
    resume: UploadFile = File(...),
    cover_letter: str | None = Form(default=None),
    facade: ApplicationAdminFacade = Depends(get_facade),
    actor: str = Depends(get_admin_actor),
):
    content = await resume.read()
    payload = IntakePayload(
        job_id=job_id,
        full_name=name,
        email=email,
        phone=phone,
        resume_filename=resume.filename or "resume.pdf",
        resume_bytes=content,
        cover_letter=cover_letter,
    )
    return facade.submit_public_application(payload, actor_name=actor)


@router.get("/sample-resume")
def download_sample_resume(name: str = "Meera Nair", role: str = "Founding Engineer"):
    pdf_bytes = _build_resume_pdf(
        name=name,
        email="meera.nair@example.in",
        phone="+91 98860 44123",
        city="Bengaluru",
        headline=f"Applicant for {role} - Python / TypeScript / B2B Ops",
        summary=(
            "5+ years building wholesale B2B commerce tools, order dispatch workflows, "
            "and high-reliability APIs for fast-moving Indian startups."
        ),
        experience=[
            "Senior Software Engineer, BharatSupply (2023-2026): Built FastAPI order engine serving 1,200+ kiranas.",
            "Software Engineer, FreshMart Ops (2021-2023): Shipped React warehouse triage tools.",
        ],
        skills=["Python", "FastAPI", "SQLAlchemy", "React", "TypeScript", "PostgreSQL"],
        education="B.Tech CSE, IIIT Bangalore (2021)",
    )
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": 'inline; filename="sample-candidate-resume.pdf"'},
    )
