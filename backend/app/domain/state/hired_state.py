from __future__ import annotations

from app.domain.entities.stage import PipelineStage
from app.domain.state.application_state import ApplicationState


class HiredState(ApplicationState):
    def state_name(self) -> str:
        return "HIRED"

    def can_transition(
        self, current: PipelineStage, target: PipelineStage, reason: str | None
    ) -> tuple[bool, str | None]:
        if not (reason and reason.strip()):
            return (
                False,
                "A reason is required to move or reopen a candidate from a terminal Hired stage.",
            )
        return True, None
