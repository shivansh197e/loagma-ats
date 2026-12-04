# Loagma ATS — Engineering Assumptions & Architectural Decisions

This document captures the explicit product, data-model, architectural, and scope decisions made for the **Loagma Founding Engineer Take-Home Task (Job Applications Admin System)**.

---

## 1. Product & Workflow Assumptions

1. **Hardcoded Admin Actor (No Auth Overhead)**
   - The admin workspace operates under a hardcoded actor `Arnav (Hiring Admin)`, overridable per-request via the `X-Admin-Actor` HTTP header.
   - All stage transitions, internal notes, tag assignments, and simulated email logs persist `actor_name` as a string so adding Google Workspace SSO / RBAC later requires zero schema rewrite.

2. **Job-Scoped Hiring Pipelines**
   - Each job owns an ordered, customizable set of `pipeline_stages` (`APPLIED`, `ACTIVE`, `HIRED`, `REJECTED`, `WITHDRAWN`), seeded automatically by `RolePipelineFactory` (`Engineering`, `Sales`, `Operations`).
   - Because stages differ per role (e.g., *Take-Home* vs. *Field Pitch* vs. *Ops Interview*), **Kanban View** is scoped to a single selected job, while **All Jobs** defaults to **Table View**. Clicking **Kanban** from `All Jobs` automatically scopes to the first open job.

3. **Flexible Non-Linear Stage Moves + Guardrails**
   - Early-stage startups frequently fast-track referrals or revisit candidates. `FlexibleJumpPolicy` allows moving between any two active stages in the same job, while `StrictSequentialPolicy` exists as a drop-in Strategy swap.
   - **Mandatory Reason Invariant** (`ApplicationState` State Pattern): Moving a candidate to `Rejected`, or reopening a candidate out of a terminal stage (`Hired`, `Rejected`, `Withdrawn`), requires a non-empty `reason` recorded in `stage_transitions`.
   - **1-Click Undo**: `MoveStageCommand` captures an immutable `StageMemento` before mutating stage state, enabling a 1-click Undo from both the toast notification and the candidate Detail Drawer.

4. **Simulated Email Outbox (No Live SMTP)**
   - Lifecycle events (`Applied`, `Take-Home`, `Offer`, `Rejected`) and manual admin emails render templated messages and persist them to `email_logs` with `delivery_status = 'SIMULATED_LOGGED'`.
   - Admins can toggle simulated email logging per stage transition in the confirmation modal and inspect all logged emails in the global **Email Outbox** drawer.

---

## 2. Data Model & Edge-Case Assumptions

1. **Separating `Applicant` (Person) from `Application` (Submission)**
   - `applicants` is unique on `email_normalized` (lowercased, trimmed).
   - A candidate can apply to **multiple different jobs** at Loagma (demonstrated in seed data by **Mohammed Farhan**, who applied to both `B2B Field Sales Executive` and `Warehouse Operations Lead`). The Detail Drawer surfaces an **Other Applications** callout linking directly between sibling applications.
   - A candidate is **blocked from submitting duplicate active applications to the same job** via a partial unique index on `applications(applicant_id, job_id) WHERE status NOT IN ('WITHDRAWN', 'ARCHIVED')`, returning `409 Conflict` (`DUPLICATE_ACTIVE_APPLICATION`).

2. **Cross-Job Stage Corruption Prevention**
   - `applications` enforces a **composite foreign key `(job_id, current_stage_id) -> pipeline_stages(job_id, id)`** at the database level, making it impossible for an Engineering candidate to ever enter a Sales stage.

3. **Optimistic Concurrency Control**
   - Every `applications` row carries an integer `version` column. Stage moves and archive/restore operations require `expected_version` and execute `WHERE id = :id AND version = :expected_version`, returning `409 Conflict` if another tab modified the application concurrently.

4. **Safe Stage Deletion & Reordering**
   - Reordering stages shifts positions through a temporary non-negative offset (`+10000`) inside a single transaction before writing `0..N-1`.
   - Deleting an occupied stage returns `409 Conflict` (`STAGE_NOT_EMPTY`) unless `migrate_to_stage_id` is provided; stages with historical `stage_transitions` are soft-archived (`is_archived = TRUE`) rather than hard-deleted so audit timelines never lose stage names.

5. **Resume Validation & Content-Addressed Storage**
   - Public intake enforces PDF-only uploads via `%PDF-` magic-byte verification and a 10 MB size limit.
   - Resumes are stored content-addressed on local disk (`backend/storage/resumes/{sha256[0:2]}/{sha256[2:4]}/{sha256}.pdf`), deduplicating identical files automatically and preventing path-traversal attacks.

6. **Append-Only Audit Trails & Soft-Deleted Notes**
   - `stage_transitions` and `email_logs` are immutable append-only tables.
   - `notes` support pinning, editing (`edited_at`), applicant-wide visibility (`application_id IS NULL`), and soft-deletion (`deleted_at`).
   - All timestamps are UTC ISO-8601; primary keys are application-generated time-ordered UUIDv7 strings portable between SQLite and PostgreSQL.

---

## 3. Architecture & Low-Level Design (LLD) Choices

1. **Clean Layered Modular Monolith (`api -> application -> domain <- infrastructure`)**
   - `backend/app/domain/` imports only the Python standard library — zero FastAPI or SQLAlchemy dependencies.
   - FastAPI routers stay thin (`5–15` lines) and call a single coarse-grained `ApplicationAdminFacade`.
   - All external dependencies (`ResumeStoragePort`, `ApplicationReadRepository`, `ApplicationWriteRepository`, `EmailChannelPort`, `NotificationObserver`) sit behind DIP/ISP ports wired in `backend/app/config/container.py`.

2. **Design Patterns Applied (High-Leverage Only)**
   - **Strategy**: `StageTransitionPolicy` (`FlexibleJumpPolicy` / `StrictSequentialPolicy`), `SearchRankingStrategy`.
   - **Abstract Factory**: `RolePipelineFactory` (`Engineering`, `Sales`, `Ops`).
   - **Singleton**: `AppSettings`, `DatabaseSessionFactory`, `InMemoryEventBus`.
   - **Observer + Template Method**: `InMemoryEventBus` dispatching to `BaseNotificationHandler` -> `SimulatedEmailObserver` and `AuditLogObserver`.
   - **Command + Memento**: `MoveStageCommand` + `CommandHistory` + `StageMemento` for undoable stage transitions.
   - **Chain of Responsibility**: `RequiredFieldsValidator -> ResumeFormatValidator -> DuplicateApplicationValidator`.
   - **State**: `ActiveStageState`, `HiredState`, `RejectedState`.
   - **Builder**: `ApplicationQueryBuilder` -> `QuerySpec`.
   - **Decorator**: `TagBadgesDecorator`, `NoteCountDecorator`, `StaleAlertDecorator` (`>= 7 days` in active stage).
   - **Adapter + Proxy**: `LocalFileSystemAdapter` wrapped by caching/MIME-checking `ResumePreviewProxy`.
   - **Null Object**: `NoOpCoverLetter`, `NullEmailNotifier`.

3. **Patterns Intentionally Deferred (Judgment Call)**
   - *Composite, Bridge, Flyweight, Prototype, Iterator, Mediator, and Visitor* were consciously skipped for this 3-day build because flat departments, single-dimension adapter swaps, normalized SQLite storage, and `InMemoryEventBus` fully satisfy Loagma's current scale without speculative complexity.

4. **Performance & Resource Bounds**
   - **SQLite FTS5 Inverted Index & WAL Tuning**: `application_search_fts` indexes candidate `full_name`, `email`, `phone` (raw + E.164), `cover_letter`, and bounded extracted PDF text (`16,000` chars) for $O(k \log V + M)$ search, falling back to escaped `LIKE` queries for wildcard/special-character inputs. Connections enable `WAL`, `synchronous=NORMAL`, `cache_size=-64000`, and `temp_store=MEMORY`.
   - **Bounded In-Memory Caches (`OrderedDict` + `deque`)**: `CommandHistory` caps undo tracking at `500` LRU applications × `10` moves (`deque(maxlen=10)`), and `ResumePreviewProxy` enforces a `64`-entry / `64 MB` byte-capped LRU cache.

---

## 4. Explicit Scope Trade-Offs (Per Brief)

| Deferred / Skipped | Rationale |
| :--- | :--- |
| **Authentication / Login / RBAC** | Explicitly excluded in the brief; `actor_name` is already persisted everywhere for clean future auth integration. |
| **Live SMTP / SES Email Sending** | Explicitly excluded; `SimulatedEmailObserver` implements `EmailChannelPort` so swapping in Resend/SES is a single adapter change. |
| **Drag-and-Drop Pipeline Builder UI** | Stage CRUD + atomic reorder APIs are built; UI focuses on daily candidate triage speed rather than rare admin configuration. |
| **AI Resume Scoring / Automated Tests** | Inline 1-page PDF review takes seconds; clean DIP boundaries make adding `pytest` suites straightforward next. |
| **Cloud Deployment** | Runs locally in two commands with zero external services or Docker required. |
