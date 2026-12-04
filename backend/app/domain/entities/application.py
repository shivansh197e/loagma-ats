from __future__ import annotations

from datetime import datetime, timezone

from app.domain.entities.collaboration import StageTransition
from app.domain.entities.cover_letter import CoverLetter, make_cover_letter
from app.domain.entities.stage import PipelineStage, StageType
from app.domain.exceptions import InvalidStageTransitionError
from app.domain.ids import new_uuid7
from app.domain.memento.stage_memento import StageMemento
from app.domain.state.active_state import ActiveStageState
from app.domain.state.application_state import ApplicationState, status_for_stage_type
from app.domain.state.hired_state import HiredState
from app.domain.state.rejected_state import RejectedState
from app.domain.strategies.transition_policy import StageTransitionPolicy


def state_for_status(status: str) -> ApplicationState:
    if status == "HIRED":
        return HiredState()
    if status in ("REJECTED", "WITHDRAWN"):
        return RejectedState()
    return ActiveStageState()


class Application:
    """Aggregate root encapsulating stage state, optimistic lock version, and Memento."""

    def __init__(
        self,
        *,
        id: str,
        job_id: str,
        applicant_id: str,
        current_stage_id: str,
        resume_file_id: str,
        cover_letter: str | CoverLetter | None,
        status: str,
        version: int,
        applied_at: datetime,
        stage_entered_at: datetime,
        source: str = "loagma_careers",
        archived_at: datetime | None = None,
    ) -> None:
        self.id = id
        self.job_id = job_id
        self.applicant_id = applicant_id
        self._current_stage_id = current_stage_id
        self.resume_file_id = resume_file_id
        self.cover_letter: CoverLetter = (
            cover_letter if isinstance(cover_letter, CoverLetter) else make_cover_letter(cover_letter)
        )
        self._status = status
        self._version = version
        self.applied_at = applied_at
        self._stage_entered_at = stage_entered_at
        self.source = source
        self.archived_at = archived_at
        self._state: ApplicationState = state_for_status(status)

    @property
    def current_stage_id(self) -> str:
        return self._current_stage_id

    @property
    def status(self) -> str:
        return self._status

    @property
    def version(self) -> int:
        return self._version

    @property
    def stage_entered_at(self) -> datetime:
        return self._stage_entered_at

    @property
    def state(self) -> ApplicationState:
        return self._state

    def create_memento(self) -> StageMemento:
        return StageMemento(
            application_id=self.id,
            previous_stage_id=self._current_stage_id,
            previous_state_name=self._state.state_name(),
            previous_status=self._status,
            previous_stage_entered_at=self._stage_entered_at,
            captured_at=datetime.now(timezone.utc),
        )

    def transition_to(
        self,
        current_stage: PipelineStage,
        target_stage: PipelineStage,
        policy: StageTransitionPolicy,
        actor_name: str,
        reason: str | None = None,
    ) -> StageTransition:
        if self.archived_at is not None or self._status == "ARCHIVED":
            raise InvalidStageTransitionError(
                "Archived applications must be restored before moving stages.", http_status=409
            )
        if target_stage.job_id != self.job_id:
            raise InvalidStageTransitionError(
                "Target stage does not belong to this application's job.", http_status=409
            )
        if target_stage.is_archived:
            raise InvalidStageTransitionError(
                "Cannot move an application into an archived stage.", http_status=409
            )
        if target_stage.id == self._current_stage_id:
            raise InvalidStageTransitionError("Application is already in the selected stage.")

        allowed, err = self._state.can_transition(current_stage, target_stage, reason)
        if not allowed:
            raise InvalidStageTransitionError(err or "Transition is not permitted in current state.")

        policy.validate_jump(current_stage, target_stage)

        now = datetime.now(timezone.utc)
        from_id = self._current_stage_id
        self._current_stage_id = target_stage.id
        self._status = status_for_stage_type(target_stage.stage_type)
        self._state = state_for_status(self._status)
        self._stage_entered_at = now
        self._version += 1

        clean_reason = reason.strip() if reason and reason.strip() else None
        return StageTransition(
            id=new_uuid7(),
            application_id=self.id,
            from_stage_id=from_id,
            to_stage_id=target_stage.id,
            actor_name=actor_name,
            reason=clean_reason,
            transitioned_at=now,
        )

    def restore_from_memento(
        self, memento: StageMemento, actor_name: str
    ) -> StageTransition:
        if memento.application_id != self.id:
            raise InvalidStageTransitionError("Memento does not match this application.")
        now = datetime.now(timezone.utc)
        from_id = self._current_stage_id
        self._current_stage_id = memento.previous_stage_id
        self._status = memento.previous_status
        self._state = state_for_status(self._status)
        self._stage_entered_at = memento.previous_stage_entered_at
        self._version += 1
        return StageTransition(
            id=new_uuid7(),
            application_id=self.id,
            from_stage_id=from_id,
            to_stage_id=memento.previous_stage_id,
            actor_name=actor_name,
            reason="Undo last stage move",
            transitioned_at=now,
        )
