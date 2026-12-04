# Loagma ATS — Job Applications Admin System

A clean-architecture full-stack **Applicant Tracking System (ATS)** built for Loagma's Founding Engineer take-home task.

## Core Capabilities

1. **Unified Candidate Triage Command Center**
   - **Table View** (default for *All Jobs*) & **Job-Scoped Kanban Board** (drag-and-drop or quick-move).
   - Debounced full-text search across name, email, phone, cover letter, and extracted PDF text, paired with Stage, Tag (`AND`/`OR`), Sort, and Archive filters synced to URL query parameters.
   - Wide 2-pane **Candidate Detail Drawer** with an **Inline PDF Resume Viewer**, collapsible Cover Letter, Cross-Role *Other Applications* links, pinned Tag Manager, Notes, and chronological Audit Timeline.
   - **Public Apply Simulator** mirroring `loagma.com/careers/` with a 1-click **Fill Sample Candidate** helper.

2. **Per-Job Pipelines & Audited Stage Engine**
   - Distinct pipelines seeded automatically for **Founding Engineer**, **B2B Field Sales Executive**, and **Warehouse Operations Lead**.
   - Optimistic concurrency locking (`version`), mandatory reasons when rejecting or reopening terminal stages, immutable `stage_transitions` history, and **1-click Undo Last Move**.

3. **Collaborative Triage & Simulated Email Outbox**
   - Pinned/editable/soft-deletable internal notes (application-scoped or applicant-wide), color-coded tags, and an event-driven **Simulated Email Outbox Drawer** logging emails on `Applied`, `Take-Home`, `Offer`, and `Rejected`.

---

## Local Setup (2 Commands)

### Prerequisites
- Python 3.11+
- Node.js 18+

### 1. Start the Backend (Auto-creates & seeds SQLite + 14 real PDF resumes)

```bash
cd backend
pip install -e .
uvicorn app.main:app --reload --port 8000
```

The API runs at `http://localhost:8000` (Swagger docs at `http://localhost:8000/docs`).

### 2. Start the Frontend

```bash
cd frontend
npm install
npm run dev
```

Open **`http://localhost:5173`** in your browser.

---

## Architecture Overview

```text
backend/app/
├── api/             # Thin FastAPI routers, Pydantic v2 DTOs, actor dependency
├── application/     # ApplicationAdminFacade, Services, MoveStageCommand, InMemoryEventBus
├── domain/          # Pure Python entities, State, Memento, Strategy, Factory, Chain, Builder, Decorators, Ports
├── infrastructure/  # SQLAlchemy 2.0 (SQLite WAL), LocalFileSystemAdapter + Proxy, SimulatedEmailObserver, Seeder
└── config/          # Singleton AppSettings & Composition Root (container.py)
```

See [ASSUMPTIONS.md](./ASSUMPTIONS.md) for detailed product, schema, edge-case, and LLD pattern decisions.
