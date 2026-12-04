from __future__ import annotations

from dataclasses import dataclass
import os
from threading import Lock

from app.application.commands.command_history import CommandHistory
from app.application.events.event_bus import InMemoryEventBus
from app.application.facade.ats_facade import ApplicationAdminFacade
from app.application.services.collaboration_service import CollaborationService
from app.application.services.intake_service import IntakeService
from app.application.services.pipeline_service import PipelineService
from app.application.services.search_service import SearchService
from app.config.settings import get_settings
from app.infrastructure.db.database import DatabaseSessionFactory, get_db_factory
from app.infrastructure.db.repositories.sql_application_repo import SqlApplicationRepository
from app.infrastructure.db.repositories.sql_audit_repo import SqlAuditRepository
from app.infrastructure.db.repositories.sql_collaboration_repo import SqlCollaborationRepository
from app.infrastructure.db.repositories.sql_pipeline_repo import SqlPipelineRepo
from app.infrastructure.db.seed import build_sample_resume_pdf, seed_if_empty
from app.infrastructure.notifications.audit_log_observer import AuditLogObserver
from app.infrastructure.notifications.null_email_notifier import NullEmailNotifier
from app.infrastructure.notifications.simulated_email_observer import SimulatedEmailObserver
from app.infrastructure.storage.local_fs_adapter import LocalFileSystemAdapter
from app.infrastructure.storage.resume_preview_proxy import ResumePreviewProxy


@dataclass
class Container:
    db: DatabaseSessionFactory
    facade: ApplicationAdminFacade
    storage: ResumePreviewProxy


_container: Container | None = None
_container_lock = Lock()


def build_container() -> Container:
    global _container
    if _container is not None:
        return _container

    with _container_lock:
        if _container is not None:
            return _container

        settings = get_settings()
        db = get_db_factory()
        db.create_schema()

        pipeline_repo = SqlPipelineRepo(db)
        app_repo = SqlApplicationRepository(db)
        audit_repo = SqlAuditRepository(db)
        collab_repo = SqlCollaborationRepository(db)

        fs_adapter = LocalFileSystemAdapter(settings.resume_storage_dir)
        storage_proxy = ResumePreviewProxy(fs_adapter)

        seed_if_empty(db, storage_proxy)

        event_bus = InMemoryEventBus.get_instance()
        event_bus.clear_subscribers()
        email_observer = SimulatedEmailObserver(audit_repo)
        audit_observer = AuditLogObserver()
        event_bus.subscribe(audit_observer)
        if os.getenv("LOAGMA_DISABLE_EMAIL_LOGS") == "1":
            event_bus.subscribe(NullEmailNotifier())
        else:
            event_bus.subscribe(email_observer)

        command_history = CommandHistory()

        intake_service = IntakeService(
            job_repo=pipeline_repo,
            stage_repo=pipeline_repo,
            app_read_repo=app_repo,
            app_write_repo=app_repo,
            storage_port=storage_proxy,
            event_bus=event_bus,
            sample_pdf_fn=build_sample_resume_pdf,
        )
        pipeline_service = PipelineService(
            job_repo=pipeline_repo,
            stage_repo=pipeline_repo,
            app_read_repo=app_repo,
            app_write_repo=app_repo,
            command_history=command_history,
            event_bus=event_bus,
        )
        search_service = SearchService(
            app_read_repo=app_repo,
            resume_repo=app_repo,
            storage_port=storage_proxy,
            command_history=command_history,
        )
        collab_service = CollaborationService(
            app_read_repo=app_repo,
            collab_repo=collab_repo,
            email_repo=audit_repo,
            email_channel=email_observer,
            event_bus=event_bus,
        )

        facade = ApplicationAdminFacade(
            intake_service=intake_service,
            pipeline_service=pipeline_service,
            search_service=search_service,
            collab_service=collab_service,
        )
        _container = Container(db=db, facade=facade, storage=storage_proxy)
        return _container
