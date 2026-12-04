from __future__ import annotations

from abc import ABC, abstractmethod


class SearchRankingStrategy(ABC):
    """Strategy interface mapping logical sort modes to SQL-safe sort descriptors."""

    @abstractmethod
    def sort_key(self) -> str:
        ...


class NewestFirstStrategy(SearchRankingStrategy):
    def sort_key(self) -> str:
        return "applied_at"


class StagePriorityStrategy(SearchRankingStrategy):
    def sort_key(self) -> str:
        return "stage_position"


class RelevanceStrategy(SearchRankingStrategy):
    def sort_key(self) -> str:
        return "updated_at"


def make_ranking_strategy(sort: str | None) -> SearchRankingStrategy:
    if sort == "stage_position":
        return StagePriorityStrategy()
    if sort == "updated_at":
        return RelevanceStrategy()
    return NewestFirstStrategy()
