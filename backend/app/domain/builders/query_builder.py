from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, timezone

from app.domain.strategies.search_ranking import NewestFirstStrategy, SearchRankingStrategy


def _to_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


@dataclass(frozen=True)
class QuerySpec:
    search_text: str | None = None
    job_id: str | None = None
    stage_id: str | None = None
    status: str | None = None
    tag_ids: list[str] = field(default_factory=list)
    tag_mode: str = "OR"
    applied_from: datetime | None = None
    applied_to: datetime | None = None
    include_archived: bool = False
    sort_by: str = "applied_at"
    sort_order: str = "desc"
    limit: int = 50
    offset: int = 0


class ApplicationQueryBuilder:
    """Fluent Builder assembling validated multi-facet application query specs."""

    def __init__(self) -> None:
        self._search_text: str | None = None
        self._job_id: str | None = None
        self._stage_id: str | None = None
        self._status: str | None = None
        self._tag_ids: list[str] = []
        self._tag_mode: str = "OR"
        self._applied_from: datetime | None = None
        self._applied_to: datetime | None = None
        self._include_archived: bool = False
        self._ranking: SearchRankingStrategy = NewestFirstStrategy()
        self._sort_order: str = "desc"
        self._limit: int = 50
        self._offset: int = 0

    def with_search_text(self, query: str | None) -> ApplicationQueryBuilder:
        self._search_text = query.strip() if query and query.strip() else None
        return self

    def with_job(self, job_id: str | None) -> ApplicationQueryBuilder:
        self._job_id = job_id.strip() if job_id and job_id.strip() else None
        return self

    def with_stage(self, stage_id: str | None) -> ApplicationQueryBuilder:
        self._stage_id = stage_id.strip() if stage_id and stage_id.strip() else None
        return self

    def with_status(self, status: str | None) -> ApplicationQueryBuilder:
        self._status = status.strip().upper() if status and status.strip() else None
        return self

    def with_tags(self, tag_ids: list[str] | None, mode: str = "OR") -> ApplicationQueryBuilder:
        if tag_ids:
            self._tag_ids = [t.strip() for t in tag_ids if t and t.strip()]
        self._tag_mode = "AND" if mode and mode.upper() == "AND" else "OR"
        return self

    def with_date_range(
        self, applied_from: datetime | None, applied_to: datetime | None
    ) -> ApplicationQueryBuilder:
        self._applied_from = _to_utc(applied_from)
        self._applied_to = _to_utc(applied_to)
        return self

    def with_include_archived(self, include: bool) -> ApplicationQueryBuilder:
        self._include_archived = bool(include)
        return self

    def with_sort_strategy(
        self, strategy: SearchRankingStrategy, order: str = "desc"
    ) -> ApplicationQueryBuilder:
        self._ranking = strategy
        self._sort_order = "asc" if order and order.lower() == "asc" else "desc"
        return self

    def with_pagination(self, limit: int = 50, offset: int = 0) -> ApplicationQueryBuilder:
        self._limit = max(1, min(limit, 200))
        self._offset = max(0, offset)
        return self

    def build(self) -> QuerySpec:
        return QuerySpec(
            search_text=self._search_text,
            job_id=self._job_id,
            stage_id=self._stage_id,
            status=self._status,
            tag_ids=list(self._tag_ids),
            tag_mode=self._tag_mode,
            applied_from=self._applied_from,
            applied_to=self._applied_to,
            include_archived=self._include_archived,
            sort_by=self._ranking.sort_key(),
            sort_order=self._sort_order,
            limit=self._limit,
            offset=self._offset,
        )
