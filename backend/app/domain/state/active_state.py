from __future__ import annotations

from app.domain.entities.stage import PipelineStage, StageType
from app.domain.state.application_state import ApplicationState


class ActiveStageState(ApplicationState):
    def state_name(self) -> str:
        return "ACTIVE"

    def can_transition(
        self, current: PipelineStage, target: PipelineStage, reason: str | None
    ) -> tuple[bool, str | None]:
        if target.stage_type == StageType.REJECTED and not (reason and reason.strip()):
            return False, "A rejection reason is required when moving a candidate to Rejected."
        return True, None
