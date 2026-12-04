from __future__ import annotations

from abc import ABC, abstractmethod

from app.domain.entities.stage import PipelineStage, StageType
from app.domain.exceptions import InvalidStageTransitionError


class StageTransitionPolicy(ABC):
    """Strategy interface governing stage jumps within a job pipeline."""

    @abstractmethod
    def validate_jump(self, current: PipelineStage, target: PipelineStage) -> None:
        ...


class FlexibleJumpPolicy(StageTransitionPolicy):
    """Allows non-linear stage transitions (e.g. referral fast-track)."""

    def validate_jump(self, current: PipelineStage, target: PipelineStage) -> None:
        return None


class StrictSequentialPolicy(StageTransitionPolicy):
    """Permits +1/-1 adjacent steps or direct move to REJECTED/WITHDRAWN."""

    def validate_jump(self, current: PipelineStage, target: PipelineStage) -> None:
        if target.stage_type in (StageType.REJECTED, StageType.WITHDRAWN):
            return None
        if abs(target.position - current.position) > 1:
            raise InvalidStageTransitionError(
                f"Strict pipeline policy forbids skipping stages ({current.name} -> {target.name})."
            )
