from __future__ import annotations

from abc import ABC, abstractmethod

from app.domain.entities.stage import PipelineStage, StageType


class ApplicationState(ABC):
    """State pattern interface governing lifecycle transition invariants."""

    @abstractmethod
    def state_name(self) -> str:
        ...

    @abstractmethod
    def can_transition(
        self, current: PipelineStage, target: PipelineStage, reason: str | None
    ) -> tuple[bool, str | None]:
        ...


def status_for_stage_type(stage_type: StageType) -> str:
    if stage_type == StageType.HIRED:
        return "HIRED"
    if stage_type == StageType.REJECTED:
        return "REJECTED"
    if stage_type == StageType.WITHDRAWN:
        return "WITHDRAWN"
    return "ACTIVE"
