from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from fpdf import FPDF
from sqlalchemy import func, select

from app.domain.entities.applicant import normalize_email, normalize_phone_e164
from app.domain.entities.job import Job, JobStatus, slugify
from app.domain.entities.stage import StageType
from app.domain.ids import new_uuid7
from app.domain.pipelines.pipeline_factory import get_pipeline_factory
from app.domain.ports.storage_port import ResumeStoragePort
from app.infrastructure.db.database import DatabaseSessionFactory
from app.infrastructure.db.orm_models import (
    ApplicantORM,
    ApplicationORM,
    ApplicationTagORM,
    EmailLogORM,
    JobORM,
    NoteORM,
    PipelineStageORM,
    ResumeFileORM,
    StageTransitionORM,
    TagORM,
)
from app.infrastructure.db.repositories.sql_application_repo import upsert_application_fts
from app.infrastructure.notifications.simulated_email_observer import EMAIL_TEMPLATES


def build_sample_resume_pdf(name: str, role: str, email: str, phone: str) -> bytes:
    """Generate a role-tailored sample PDF for the Public Apply Simulator."""
    r = role.lower()
    if "sales" in r:
        summary = (
            "5+ years driving B2B kirana & HORECA merchant acquisition, beat-plan expansion, "
            "and monthly GMV growth for wholesale grocery startups."
        )
        exp = [
            "Territory Sales Manager, Udaan (2023-2026): Onboarded 400+ kirana stores with 91% repeat orders.",
            "Field Sales Executive, Jumbotail (2021-2023): Grew cluster GMV 3x across South Bengaluru.",
        ]
        skills = ["Kirana Onboarding", "B2B FMCG Sales", "Beat Planning", "Account Management"]
    elif "warehouse" in r or "operat" in r:
        summary = (
            "5+ years leading dark-store fulfillment, cold-chain QC, FIFO inventory accuracy, "
            "and dawn fleet dispatch SLAs."
        )
        exp = [
            "Hub Operations Lead, BigBasket B2B (2023-2026): Managed 40 pickers and 15 delivery vans.",
            "Shift Lead, NinjaCart (2021-2023): Reduced crate shrinkage below 0.4%.",
        ]
        skills = ["FIFO Inventory", "Cold-Chain QC", "Fleet Dispatch", "WMS"]
    else:
        summary = (
            "5+ years building wholesale B2B commerce tools, order dispatch workflows, "
            "and high-reliability APIs for fast-moving Indian startups."
        )
        exp = [
            "Senior Software Engineer, BharatSupply (2023-2026): Built FastAPI order engine serving 1,200+ kiranas.",
            "Software Engineer, FreshMart Ops (2021-2023): Shipped React warehouse triage tools.",
        ]
        skills = ["Python", "FastAPI", "SQLAlchemy", "React", "TypeScript", "PostgreSQL"]

    return _build_resume_pdf(
        name=name,
        email=email,
        phone=phone,
        city="Bengaluru",
        headline=f"Applicant for {role} - Loagma",
        summary=summary,
        experience=exp,
        skills=skills,
        education="B.Tech / BBA, Bengaluru (2021)",
    )


def _latin1(text: str) -> str:
    cleaned = (
        text.replace("\u2014", "-")
        .replace("\u2013", "-")
        .replace("\u2018", "'")
        .replace("\u2019", "'")
        .replace("\u201c", '"')
        .replace("\u201d", '"')
    )
    return cleaned.encode("latin-1", errors="replace").decode("latin-1")


def _build_resume_pdf(
    *,
    name: str,
    email: str,
    phone: str,
    city: str,
    headline: str,
    summary: str,
    experience: list[str],
    skills: list[str],
    education: str,
) -> bytes:
    """Generate a clean 1-page PDF resume via fpdf2 for instant inline preview."""
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=14)
    pdf.add_page()

    pdf.set_font("Helvetica", "B", 18)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(0, 9, _latin1(name), ln=True)

    pdf.set_font("Helvetica", "", 10)
    pdf.set_text_color(71, 85, 105)
    pdf.cell(0, 6, _latin1(f"{headline}  |  {city}  |  {email}  |  {phone}"), ln=True)
    pdf.ln(3)

    pdf.set_draw_color(203, 213, 225)
    pdf.line(10, pdf.get_y(), 200, pdf.get_y())
    pdf.ln(4)

    def section(title: str) -> None:
        pdf.set_font("Helvetica", "B", 11)
        pdf.set_text_color(79, 70, 229)
        pdf.cell(0, 7, title.upper(), ln=True)
        pdf.set_text_color(30, 41, 59)
        pdf.set_font("Helvetica", "", 10)

    section("Summary")
    pdf.multi_cell(0, 5.5, _latin1(summary))
    pdf.ln(3)

    section("Experience")
    for item in experience:
        pdf.multi_cell(0, 5.5, _latin1(f"- {item}"))
        pdf.ln(1)
    pdf.ln(2)

    section("Core Skills")
    pdf.multi_cell(0, 5.5, _latin1(", ".join(skills)))
    pdf.ln(3)

    section("Education")
    pdf.multi_cell(0, 5.5, _latin1(education))

    return bytes(pdf.output())


SEED_TAGS: list[tuple[str, str]] = [
    ("Strong Python", "#4F46E5"),
    ("FastAPI", "#0EA5E9"),
    ("Startup DNA", "#8B5CF6"),
    ("Immediate Joiner", "#10B981"),
    ("Kirana Network", "#F59E0B"),
    ("B2B Quota Crusher", "#EC4899"),
    ("Cold-Chain Ops", "#06B6D4"),
    ("Referral", "#6366F1"),
    ("High Priority", "#EF4444"),
    ("Needs Follow-up", "#F97316"),
]


def seed_if_empty(db: DatabaseSessionFactory, storage: ResumeStoragePort) -> None:
    """Idempotently seed Loagma jobs, custom pipelines, tags, 14 applications & PDFs."""
    with db.session_scope() as session:
        existing_jobs = session.scalar(select(func.count(JobORM.id))) or 0
        if existing_jobs > 0:
            return

        now = datetime.now(timezone.utc)
        actor = "Arnav (Hiring Admin)"

        # 1. Seed 3 Loagma Jobs + role-specific pipelines via RolePipelineFactory
        jobs_spec = [
            (
                "Founding Engineer",
                "Engineering",
                "Own core order-routing, kirana catalog pricing, and warehouse dispatch APIs for 500+ B2B orders/day.",
            ),
            (
                "B2B Field Sales Executive",
                "Sales",
                "Onboard kirana stores and HORECA buyers across Bengaluru and Hyderabad wholesale clusters.",
            ),
            (
                "Warehouse Operations Lead",
                "Operations",
                "Lead dark-store fulfillment, cold-chain QC, and dawn dispatch SLAs across city hubs.",
            ),
        ]

        job_objs: dict[str, JobORM] = {}
        stages_by_job: dict[str, dict[str, PipelineStageORM]] = {}

        for idx, (title, dept, desc) in enumerate(jobs_spec):
            job_id = new_uuid7()
            job = JobORM(
                id=job_id,
                slug=slugify(title),
                title=title,
                department=dept,
                status=JobStatus.OPEN.value,
                description=desc,
                created_at=now - timedelta(days=30 - idx * 3),
            )
            session.add(job)
            job_objs[title] = job

            factory = get_pipeline_factory(dept)
            stages = factory.create_stages(job_id)
            stages_by_job[title] = {}
            for st in stages:
                st_orm = PipelineStageORM(
                    id=st.id,
                    job_id=st.job_id,
                    name=st.name,
                    slug=st.slug,
                    position=st.position,
                    stage_type=st.stage_type.value,
                    is_terminal=st.is_terminal,
                    is_archived=False,
                    auto_email_template=st.auto_email_template,
                )
                session.add(st_orm)
                stages_by_job[title][st.name] = st_orm

        # 2. Seed 10 Tags
        tags_by_name: dict[str, TagORM] = {}
        for name, color in SEED_TAGS:
            tag = TagORM(
                id=new_uuid7(),
                name=name,
                slug=slugify(name),
                color_hex=color,
                created_at=now - timedelta(days=20),
            )
            session.add(tag)
            tags_by_name[name] = tag

        session.flush()

        # 3. Seed 14 Realistic Indian Candidates (Mohammed Farhan applies to 2 roles!)
        candidates: list[dict[str, Any]] = [
            {
                "name": "Aarav Kulkarni",
                "email": "aarav.kulkarni@example.in",
                "phone": "+91 98450 11234",
                "city": "Bengaluru",
                "job": "Founding Engineer",
                "stage_path": ["Applied", "Resume Screen", "Take-Home", "Technical Call", "Offer"],
                "days_ago": 11,
                "stage_days_ago": 2,
                "headline": "Senior Backend Engineer (Python / FastAPI / Postgres)",
                "summary": "6 years building high-throughput B2B commerce and logistics platforms in India. Scaled order pipelines to 40k orders/day.",
                "experience": [
                    "Staff Backend Engineer, KiranaKart (2023-2026): Designed FastAPI + Postgres inventory ledger and route optimizer.",
                    "Software Engineer, Razorpay (2020-2023): Built idempotent webhook & reconciliation workers in Python.",
                ],
                "skills": ["Python", "FastAPI", "SQLAlchemy", "PostgreSQL", "Redis", "Docker", "React"],
                "education": "B.Tech CSE, NIT Surathkal (2020)",
                "cover_letter": "Excited about Loagma's 500+ B2B orders/day momentum. I have built wholesale ordering engines and warehouse sync APIs from zero to scale.",
                "tags": ["Strong Python", "FastAPI", "Startup DNA", "High Priority"],
                "notes": [("Built an impressive clean-architecture take-home with zero N+1 queries.", True, False)],
            },
            {
                "name": "Diya Menon",
                "email": "diya.menon@example.in",
                "phone": "+91 99001 44512",
                "city": "Bengaluru",
                "job": "Founding Engineer",
                "stage_path": ["Applied", "Resume Screen", "Take-Home"],
                "days_ago": 10,
                "stage_days_ago": 9,  # Stale alert!
                "headline": "Full-Stack Engineer (TypeScript / React / Python)",
                "summary": "4.5 years shipping internal ops consoles and storefront checkout flows for B2B SaaS & quick-commerce startups.",
                "experience": [
                    "Product Engineer, Zepto Ops Tools (2023-2026): Built picker dispatch dashboards in React + TypeScript.",
                    "Software Engineer, Freshworks (2021-2023): Worked on REST APIs and analytics widgets.",
                ],
                "skills": ["TypeScript", "React", "Tailwind CSS", "Python", "FastAPI", "SQLite"],
                "education": "B.E. Information Science, RVCE Bengaluru (2021)",
                "cover_letter": "I love building high-leverage internal tools for ops teams and founders.",
                "tags": ["FastAPI", "Immediate Joiner", "Needs Follow-up"],
                "notes": [("Take-home brief sent 9 days ago — ping Diya on status.", False, False)],
            },
            {
                "name": "Rohan Deshmukh",
                "email": "rohan.deshmukh@example.in",
                "phone": "+91 97654 22190",
                "city": "Pune",
                "job": "Founding Engineer",
                "stage_path": ["Applied", "Resume Screen", "Take-Home", "Technical Call", "Offer", "Hired"],
                "days_ago": 18,
                "stage_days_ago": 1,
                "headline": "Founding Backend & Infra Engineer",
                "summary": "7 years in early-stage Indian startups leading backend systems, Postgres tuning, and CI/CD automation.",
                "experience": [
                    "Lead Engineer, AgriMandi (2022-2026): Architected mandi pricing and credit-line microservices.",
                    "Backend Developer, Swiggy (2019-2022): Worked on delivery partner assignment engine.",
                ],
                "skills": ["Python", "Go", "PostgreSQL", "Kafka", "AWS", "FastAPI"],
                "education": "B.Tech, COEP Pune (2019)",
                "cover_letter": None,
                "tags": ["Strong Python", "Startup DNA", "Referral"],
                "notes": [("Accepted verbal offer; joining Monday!", True, False)],
            },
            {
                "name": "Ananya Iyer",
                "email": "ananya.iyer@example.in",
                "phone": "+91 98201 77832",
                "city": "Chennai",
                "job": "Founding Engineer",
                "stage_path": ["Applied", "Resume Screen"],
                "days_ago": 4,
                "stage_days_ago": 3,
                "headline": "Software Engineer (Python / Django / React)",
                "summary": "3 years developing ERP integrations and GST invoicing APIs for SME wholesalers.",
                "experience": [
                    "Software Engineer, Zoho (2023-2026): Built Zoho Books GST reconciliation pipelines.",
                ],
                "skills": ["Python", "Django", "FastAPI", "React", "MySQL"],
                "education": "B.E. CSE, Anna University (2023)",
                "cover_letter": "Strong domain fit with wholesale invoicing and GST compliance workflows.",
                "tags": ["Strong Python", "Immediate Joiner"],
                "notes": [],
            },
            {
                "name": "Siddharth Verma",
                "email": "siddharth.verma@example.in",
                "phone": "+91 98112 66401",
                "city": "Gurugram",
                "job": "Founding Engineer",
                "stage_path": ["Applied"],
                "days_ago": 1,
                "stage_days_ago": 1,
                "headline": "Full-Stack Developer (Next.js / Node / Python)",
                "summary": "2.5 years building SaaS dashboards, REST APIs, and Postgres schemas.",
                "experience": [
                    "SDE-1, Shiprocket (2024-2026): Implemented courier tracking webhooks and merchant portal views.",
                ],
                "skills": ["TypeScript", "React", "Node.js", "Python", "PostgreSQL"],
                "education": "B.Tech IT, NSUT Delhi (2024)",
                "cover_letter": "Looking to join a 0->1 founding engineering team where I can ship daily.",
                "tags": ["Startup DNA"],
                "notes": [],
            },
            {
                "name": "Karan Malhotra",
                "email": "karan.malhotra@example.in",
                "phone": "+91 98711 90342",
                "city": "Delhi NCR",
                "job": "Founding Engineer",
                "stage_path": ["Applied", "Resume Screen", "Rejected"],
                "rejection_reason": "Primarily static frontend experience; role requires deep Python/SQL backend ownership.",
                "days_ago": 14,
                "stage_days_ago": 5,
                "headline": "Frontend UI Developer",
                "summary": "2 years building marketing landing pages and Webflow/React sites.",
                "experience": [
                    "UI Developer, PixelCraft Agency (2024-2026): Built responsive marketing websites.",
                ],
                "skills": ["HTML", "CSS", "React", "Figma"],
                "education": "BCA, IP University (2024)",
                "cover_letter": None,
                "tags": [],
                "notes": [],
            },
            {
                "name": "Mohammed Farhan",
                "email": "farhan.m@example.in",
                "phone": "+91 99802 33118",
                "city": "Bengaluru",
                "job": "B2B Field Sales Executive",
                "stage_path": ["Applied", "Phone Screen", "Field Pitch", "Offer"],
                "days_ago": 9,
                "stage_days_ago": 2,
                "headline": "Senior Territory Sales Manager — FMCG & Kirana Distribution",
                "summary": "5 years onboarding 800+ general trade kirana retailers across South Bengaluru and Hosur Road.",
                "experience": [
                    "Territory Sales Lead, Udaan (2022-2026): Grew monthly GMV from Rs 45L to Rs 1.8Cr across 420 kiranas.",
                    "Sales Executive, Britannia (2021-2022): Managed distributor beat plans and SKU penetration.",
                ],
                "skills": ["Kirana Onboarding", "B2B FMCG Sales", "Beat Planning", "Kannada/Hindi/English"],
                "education": "BBA, St. Joseph's College Bengaluru (2021)",
                "cover_letter": "I already have direct relationships with 300+ kirana store owners in Bommanahalli and HSR.",
                "tags": ["Kirana Network", "B2B Quota Crusher", "High Priority"],
                "notes": [("Cross-applied to Warehouse Ops Lead too — strongest fit is Field Sales.", True, True)],
            },
            {
                "name": "Priya Nair",
                "email": "priya.nair@example.in",
                "phone": "+91 98451 55209",
                "city": "Bengaluru",
                "job": "B2B Field Sales Executive",
                "stage_path": ["Applied", "Phone Screen", "Field Pitch"],
                "days_ago": 12,
                "stage_days_ago": 8,  # Stale alert!
                "headline": "B2B HORECA & Grocery Account Executive",
                "summary": "4 years selling wholesale staples and dairy to restaurants, cloud kitchens, and mini-marts.",
                "experience": [
                    "Key Account Executive, Hyperpure (2022-2026): Managed 110 HORECA accounts with 92% monthly retention.",
                ],
                "skills": ["HORECA Sales", "Account Management", "Credit Collections", "CRM"],
                "education": "B.Com, Christ University (2022)",
                "cover_letter": "Consistently exceeded quarterly onboarding targets at Hyperpure.",
                "tags": ["B2B Quota Crusher", "Needs Follow-up"],
                "notes": [],
            },
            {
                "name": "Vikram Singhania",
                "email": "vikram.singhania@example.in",
                "phone": "+91 98290 41122",
                "city": "Hyderabad",
                "job": "B2B Field Sales Executive",
                "stage_path": ["Applied", "Phone Screen"],
                "days_ago": 3,
                "stage_days_ago": 2,
                "headline": "Field Sales Representative — General Trade",
                "summary": "3 years in wholesale edible oil and staples distribution across Hyderabad clusters.",
                "experience": [
                    "Sales Officer, Jumbotail (2023-2026): Onboarded 250+ kirana stores in Kukatpally and Miyapur.",
                ],
                "skills": ["Kirana Onboarding", "SKU Merchandising", "Telugu/Hindi"],
                "education": "B.Sc, Osmania University (2023)",
                "cover_letter": None,
                "tags": ["Kirana Network", "Immediate Joiner"],
                "notes": [],
            },
            {
                "name": "Neha Joshi",
                "email": "neha.joshi@example.in",
                "phone": "+91 98230 88741",
                "city": "Pune",
                "job": "B2B Field Sales Executive",
                "stage_path": ["Applied"],
                "days_ago": 1,
                "stage_days_ago": 1,
                "headline": "Enterprise & Wholesale Sales Associate",
                "summary": "2 years driving B2B merchant acquisition for POS and wholesale supply apps.",
                "experience": [
                    "BD Executive, Khatabook (2024-2026): Closed 60+ merchant subscriptions per month.",
                ],
                "skills": ["Cold Outreach", "Merchant Onboarding", "Negotiation"],
                "education": "MBA Marketing, MIT Pune (2024)",
                "cover_letter": "Eager to relocate to Bengaluru for Loagma's field expansion.",
                "tags": ["Startup DNA"],
                "notes": [],
            },
            {
                "name": "Suresh Babu",
                "email": "suresh.babu@example.in",
                "phone": "+91 97400 12098",
                "city": "Bengaluru",
                "job": "B2B Field Sales Executive",
                "stage_path": ["Applied", "Phone Screen", "Rejected"],
                "rejection_reason": "Expecting purely inside-sales desk role; position requires daily field visits.",
                "days_ago": 7,
                "stage_days_ago": 4,
                "headline": "Inside Sales & Telecalling Lead",
                "summary": "4 years managing outbound B2C telecalling teams.",
                "experience": [
                    "Inside Sales Associate, Byju's (2022-2026): Handled inbound/outbound phone demos.",
                ],
                "skills": ["Telecalling", "CRM", "Lead Qualification"],
                "education": "B.A., Bangalore University (2022)",
                "cover_letter": None,
                "tags": [],
                "notes": [],
            },
            {
                "name": "Rajeshwari Gowda",
                "email": "rajeshwari.gowda@example.in",
                "phone": "+91 99162 74500",
                "city": "Bengaluru",
                "job": "Warehouse Operations Lead",
                "stage_path": ["Applied", "Screening", "Ops Interview", "Offer", "Hired"],
                "days_ago": 15,
                "stage_days_ago": 2,
                "headline": "Dark-Store & Hub Operations Manager",
                "summary": "6 years running 20,000 sq ft FMCG & fresh-produce fulfillment hubs with <0.4% shrinkage.",
                "experience": [
                    "Hub Manager, BigBasket B2B (2022-2026): Managed 45 pickers/packers and 18 dawn delivery vans.",
                    "Shift Supervisor, NinjaCart (2020-2022): Led crate sorting and cold-chain QC.",
                ],
                "skills": ["FIFO Inventory", "Cold-Chain QC", "Fleet Dispatch", "WMS", "Shrinkage Control"],
                "education": "MBA Supply Chain, Symbiosis (2020)",
                "cover_letter": "Deep hands-on experience running dawn dispatch for 600+ daily wholesale orders.",
                "tags": ["Cold-Chain Ops", "Startup DNA", "High Priority"],
                "notes": [("Strongest ops leader interviewed so far — signed offer.", True, False)],
            },
            {
                "name": "Amitabh Tiwari",
                "email": "amitabh.tiwari@example.in",
                "phone": "+91 98391 65120",
                "city": "Lucknow / Bengaluru",
                "job": "Warehouse Operations Lead",
                "stage_path": ["Applied", "Screening", "Ops Interview"],
                "days_ago": 6,
                "stage_days_ago": 3,
                "headline": "Assistant Warehouse Manager — Staples & Cold Storage",
                "summary": "5 years overseeing inbound GRN, bin slotting, and last-mile route manifest.",
                "experience": [
                    "Warehouse Lead, Blinkit (2022-2026): Managed 3 dark stores with 98.7% fill rate.",
                ],
                "skills": ["GRN", "Cycle Counting", "Picker Productivity", "Safety Compliance"],
                "education": "B.Sc Logistics, Lucknow University (2021)",
                "cover_letter": "Available to join within 15 days.",
                "tags": ["Cold-Chain Ops", "Immediate Joiner"],
                "notes": [],
            },
            {
                "name": "Mohammed Farhan",
                "email": "farhan.m@example.in",
                "phone": "+91 99802 33118",
                "city": "Bengaluru",
                "job": "Warehouse Operations Lead",
                "stage_path": ["Applied", "Screening"],
                "days_ago": 5,
                "stage_days_ago": 4,
                "headline": "Territory Sales & Hub Dispatch Coordinator",
                "summary": "5 years across kirana sales and hub-level delivery reconciliation in South Bengaluru.",
                "experience": [
                    "Territory Sales & Dispatch Lead, Udaan (2022-2026): Coordinated van loading and COD reconciliation.",
                ],
                "skills": ["Dispatch Coordination", "COD Reconciliation", "Kirana Network"],
                "education": "BBA, St. Joseph's College Bengaluru (2021)",
                "cover_letter": "Also applied to B2B Field Sales Executive — open to either ops or sales leadership.",
                "tags": ["Kirana Network"],
                "notes": [],
            },
        ]

        applicant_cache: dict[str, ApplicantORM] = {}
        resume_cache: dict[tuple[str, str], ResumeFileORM] = {}

        for item in candidates:
            email_norm = normalize_email(item["email"])
            applicant = applicant_cache.get(email_norm)
            if applicant is None:
                applicant = ApplicantORM(
                    id=new_uuid7(),
                    email_normalized=email_norm,
                    email_raw=item["email"],
                    full_name=item["name"],
                    phone_e164=normalize_phone_e164(item["phone"]),
                    phone_raw=item["phone"],
                    created_at=now - timedelta(days=item["days_ago"]),
                )
                session.add(applicant)
                applicant_cache[email_norm] = applicant

            resume_key = (email_norm, item["job"])
            resume_orm = resume_cache.get(resume_key)
            if resume_orm is None:
                pdf_bytes = _build_resume_pdf(
                    name=item["name"],
                    email=item["email"],
                    phone=item["phone"],
                    city=item["city"],
                    headline=item["headline"],
                    summary=item["summary"],
                    experience=item["experience"],
                    skills=item["skills"],
                    education=item["education"],
                )
                stored = storage.save(f"{slugify(item['name'])}-{slugify(item['job'])}-resume.pdf", pdf_bytes)
                resume_orm = ResumeFileORM(
                    id=new_uuid7(),
                    sha256_hex=stored.sha256_hex,
                    original_filename=stored.original_filename,
                    mime_type=stored.mime_type,
                    size_bytes=stored.size_bytes,
                    storage_backend=stored.storage_backend,
                    storage_key=stored.storage_key,
                    extracted_text=stored.extracted_text,
                    created_at=now - timedelta(days=item["days_ago"]),
                )
                session.add(resume_orm)
                resume_cache[resume_key] = resume_orm

            session.flush()
            job = job_objs[item["job"]]
            job_stages = stages_by_job[item["job"]]
            stage_path: list[str] = item["stage_path"]
            final_stage = job_stages[stage_path[-1]]

            if final_stage.stage_type == StageType.HIRED.value:
                app_status = "HIRED"
            elif final_stage.stage_type == StageType.REJECTED.value:
                app_status = "REJECTED"
            else:
                app_status = "ACTIVE"

            applied_at = now - timedelta(days=item["days_ago"])
            stage_entered_at = now - timedelta(days=item["stage_days_ago"])

            app_id = new_uuid7()
            app_orm = ApplicationORM(
                id=app_id,
                job_id=job.id,
                applicant_id=applicant.id,
                current_stage_id=final_stage.id,
                resume_file_id=resume_orm.id,
                cover_letter=item["cover_letter"],
                source="loagma_careers",
                status=app_status,
                version=len(stage_path),
                applied_at=applied_at,
                stage_entered_at=stage_entered_at,
            )
            session.add(app_orm)
            session.flush()
            if db.is_sqlite:
                upsert_application_fts(
                    session,
                    application_id=app_id,
                    full_name=applicant.full_name,
                    email=applicant.email_raw,
                    phone_raw=applicant.phone_raw,
                    phone_e164=applicant.phone_e164,
                    cover_letter=app_orm.cover_letter,
                    extracted_text=resume_orm.extracted_text,
                )

            # Build historical transitions + simulated emails along the stage_path
            prev_stage: PipelineStageORM | None = None
            steps_count = len(stage_path)
            for s_idx, stage_name in enumerate(stage_path):
                target = job_stages[stage_name]
                if s_idx == 0:
                    t_time = applied_at
                elif s_idx == steps_count - 1:
                    t_time = stage_entered_at
                else:
                    frac = s_idx / max(1, steps_count - 1)
                    t_time = applied_at + (stage_entered_at - applied_at) * frac

                tr_id = new_uuid7()
                reason = None
                if s_idx == 0:
                    reason = "Public careers form submission"
                elif target.stage_type == StageType.REJECTED.value:
                    reason = item.get("rejection_reason", "Not a fit for current opening.")

                session.add(
                    StageTransitionORM(
                        id=tr_id,
                        application_id=app_id,
                        from_stage_id=prev_stage.id if prev_stage else None,
                        to_stage_id=target.id,
                        actor_name=actor,
                        reason=reason,
                        transitioned_at=t_time,
                    )
                )
                session.flush()

                tpl_key = target.auto_email_template
                if tpl_key and tpl_key in EMAIL_TEMPLATES:
                    subj_tpl, body_tpl = EMAIL_TEMPLATES[tpl_key]
                    ctx = {
                        "applicant_name": item["name"],
                        "job_title": job.title,
                        "actor_name": actor,
                    }
                    session.add(
                        EmailLogORM(
                            id=new_uuid7(),
                            application_id=app_id,
                            applicant_id=applicant.id,
                            transition_id=tr_id,
                            recipient_email=item["email"],
                            subject=subj_tpl.format(**ctx),
                            body_text=body_tpl.format(**ctx),
                            template_key=tpl_key,
                            trigger_type=(
                                "APPLICATION_SUBMITTED"
                                if s_idx == 0
                                else f"STAGE_MOVE:{target.name}"
                            ),
                            delivery_status="SIMULATED_LOGGED",
                            actor_name=actor,
                            created_at=t_time,
                        )
                    )
                prev_stage = target

            # Attach tags
            for t_name in item["tags"]:
                tag_orm = tags_by_name[t_name]
                session.add(
                    ApplicationTagORM(
                        application_id=app_id,
                        tag_id=tag_orm.id,
                        tagged_by=actor,
                        tagged_at=applied_at + timedelta(hours=2),
                    )
                )

            # Attach notes
            for body_text, is_pinned, applicant_wide in item["notes"]:
                session.add(
                    NoteORM(
                        id=new_uuid7(),
                        applicant_id=applicant.id,
                        application_id=None if applicant_wide else app_id,
                        author_name=actor,
                        body=body_text,
                        is_pinned=is_pinned,
                        created_at=stage_entered_at + timedelta(hours=1),
                    )
                )
