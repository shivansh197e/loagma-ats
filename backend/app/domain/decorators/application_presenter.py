from __future__ import annotations

from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any


class ApplicationView(ABC):
    """Decorator component interface for enriching application list/card payloads."""

    @abstractmethod
    def render(self) -> dict[str, Any]:
        ...


class BaseApplicationView(ApplicationView):
    def __init__(self, base_data: dict[str, Any]) -> None:
        self._data = dict(base_data)

    def render(self) -> dict[str, Any]:
        return dict(self._data)


class ApplicationViewDecorator(ApplicationView):
    def __init__(self, wrapped: ApplicationView) -> None:
        self._wrapped = wrapped


class TagBadgesDecorator(ApplicationViewDecorator):
    def __init__(self, wrapped: ApplicationView, tags: list[dict[str, Any]]) -> None:
        super().__init__(wrapped)
        self._tags = tags

    def render(self) -> dict[str, Any]:
        data = self._wrapped.render()
        data["tags"] = self._tags
        return data


class NoteCountDecorator(ApplicationViewDecorator):
    def __init__(self, wrapped: ApplicationView, note_count: int) -> None:
        super().__init__(wrapped)
        self._note_count = note_count

    def render(self) -> dict[str, Any]:
        data = self._wrapped.render()
        data["note_count"] = self._note_count
        return data


class StaleAlertDecorator(ApplicationViewDecorator):
    """Flags active applications resting in the same stage longer than threshold."""

    def __init__(
        self,
        wrapped: ApplicationView,
        stage_entered_at: datetime,
        is_terminal: bool,
        threshold_days: int = 7,
        is_archived: bool = False,
    ) -> None:
        super().__init__(wrapped)
        self._stage_entered_at = stage_entered_at
        self._is_terminal = is_terminal
        self._threshold_days = threshold_days
        self._is_archived = is_archived

    def render(self) -> dict[str, Any]:
        data = self._wrapped.render()
        if self._is_terminal or self._is_archived:
            data["is_stale"] = False
            data["days_in_stage"] = 0
            return data
        entered = self._stage_entered_at
        if entered.tzinfo is None:
            entered = entered.replace(tzinfo=timezone.utc)
        days = max(0, (datetime.now(timezone.utc) - entered).days)
        data["days_in_stage"] = days
        data["is_stale"] = days >= self._threshold_days
        return data
