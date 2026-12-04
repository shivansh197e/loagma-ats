from __future__ import annotations

from datetime import datetime
from typing import Any

from app.application.commands.command_history import CommandHistory
from app.config.settings import get_settings
from app.domain.builders.query_builder import ApplicationQueryBuilder
from app.domain.decorators.application_presenter import (
    BaseApplicationView,
    NoteCountDecorator,
    StaleAlertDecorator,
    TagBadgesDecorator,
)
from app.domain.entities.collaboration import ResumePreview
from app.domain.entities.cover_letter import make_cover_letter
from app.domain.exceptions import NotFoundError
from app.domain.ports.repositories import ApplicationReadRepository, ResumeFileRepository
from app.domain.ports.storage_port import ResumeStoragePort
from app.domain.strategies.search_ranking import make_ranking_strategy


def enrich_application_detail(detail: dict[str, Any], can_undo: bool) -> dict[str, Any]:
    cl = make_cover_letter(detail.get("cover_letter"))
    detail["has_cover_letter"] = cl.has_content()
    detail["cover_letter_display"] = cl.get_display_text()
    detail["can_undo"] = can_undo
    return detail


class SearchService:
    """Executes multi-facet application searches and enriches list views with decorators."""

    def __init__(
        self,
        *,
        app_read_repo: ApplicationReadRepository,
        resume_repo: ResumeFileRepository,
        storage_port: ResumeStoragePort,
        command_history: CommandHistory,
    ) -> None:
        self._read_repo = app_read_repo
        self._resume_repo = resume_repo
        self._storage = storage_port
        self._history = command_history

    def search_applications(
        self,
        *,
        q: str | None = None,
        job_id: str | None = None,
        stage_id: str | None = None,
        status: str | None = None,
        tags: list[str] | None = None,
        tag_mode: str = "OR",
        applied_from: datetime | None = None,
        applied_to: datetime | None = None,
        include_archived: bool = False,
        sort: str = "applied_at",
        order: str = "desc",
        limit: int = 50,
        offset: int = 0,
    ) -> dict[str, Any]:
        spec = (
            ApplicationQueryBuilder()
            .with_search_text(q)
            .with_job(job_id)
            .with_stage(stage_id)
            .with_status(status)
            .with_tags(tags, mode=tag_mode)
            .with_date_range(applied_from, applied_to)
            .with_include_archived(include_archived)
            .with_sort_strategy(make_ranking_strategy(sort), order=order)
            .with_pagination(limit=limit, offset=offset)
            .build()
        )
        raw = self._read_repo.search(spec)
        threshold = get_settings().stale_stage_days
        undoable_ids = self._history.get_undoable_ids(
            item["base"]["id"] for item in raw["items"]
        )

        decorated_items = []
        for item in raw["items"]:
            entered_at = datetime.fromisoformat(item["stage_entered_at"])
            view = BaseApplicationView(item["base"])
            view = TagBadgesDecorator(view, item["tags"])
            view = NoteCountDecorator(view, item["note_count"])
            view = StaleAlertDecorator(
                view,
                stage_entered_at=entered_at,
                is_terminal=item["is_terminal"],
                threshold_days=threshold,
                is_archived=item["base"].get("archived_at") is not None,
            )
            rendered = view.render()
            rendered["can_undo"] = rendered["id"] in undoable_ids
            decorated_items.append(rendered)

        return {
            "items": decorated_items,
            "total": raw["total"],
            "limit": spec.limit,
            "offset": spec.offset,
            "metrics": raw["metrics"],
        }

    def get_application_detail(self, application_id: str) -> dict[str, Any]:
        detail = self._read_repo.get_detail(application_id)
        if detail is None:
            raise NotFoundError("Application not found.")
        return enrich_application_detail(detail, self._history.has_undo(application_id))

    def get_resume_preview(self, resume_file_id: str) -> ResumePreview:
        meta = self._resume_repo.get_resume_file(resume_file_id)
        if meta is None:
            raise NotFoundError("Resume file not found.")
        return self._storage.read_preview(
            resume_file_id=meta.id,
            storage_key=meta.storage_key,
            filename=meta.original_filename,
            mime_type=meta.mime_type,
        )
