from __future__ import annotations

from dataclasses import dataclass

from app.application.commands.base_command import Command
from app.domain.entities.application import Application
from app.domain.entities.collaboration import StageTransition
from app.domain.entities.stage import PipelineStage
from app.domain.memento.stage_memento import StageMemento
from app.domain.ports.repositories import ApplicationWriteRepository
from app.domain.strategies.transition_policy import StageTransitionPolicy


@dataclass
class StageMoveCommandResult:
    application: Application
    transition: StageTransition
    from_stage: PipelineStage
    to_stage: PipelineStage


class MoveStageCommand(Command):
    """Encapsulates an atomic stage move + StageMemento snapshot for 1-click undo."""

    def __init__(
        self,
        *,
        application: Application,
        current_stage: PipelineStage,
        target_stage: PipelineStage,
        policy: StageTransitionPolicy,
        write_repo: ApplicationWriteRepository,
        actor_name: str,
        reason: str | None,
        expected_version: int,
    ) -> None:
        self._application = application
        self._current_stage = current_stage
        self._target_stage = target_stage
        self._policy = policy
        self._write_repo = write_repo
        self._actor_name = actor_name
        self._reason = reason
        self._expected_version = expected_version
        self._memento: StageMemento | None = None

    def execute(self) -> StageMoveCommandResult:
        self._memento = self._application.create_memento()
        transition = self._application.transition_to(
            current_stage=self._current_stage,
            target_stage=self._target_stage,
            policy=self._policy,
            actor_name=self._actor_name,
            reason=self._reason,
        )
        updated = self._write_repo.update_stage_with_version_check(
            self._application, self._expected_version, transition
        )
        self._application = updated
        return StageMoveCommandResult(
            application=updated,
            transition=transition,
            from_stage=self._current_stage,
            to_stage=self._target_stage,
        )

    @property
    def previous_stage_id(self) -> str:
        if self._memento is None:
            raise RuntimeError("MoveStageCommand has not been executed.")
        return self._memento.previous_stage_id

    def undo(self, actor_name: str | None = None) -> StageMoveCommandResult:
        if self._memento is None:
            raise RuntimeError("Cannot undo MoveStageCommand before execute().")
        expected_ver = self._application.version
        transition = self._application.restore_from_memento(
            self._memento, actor_name=actor_name or self._actor_name
        )
        updated = self._write_repo.update_stage_with_version_check(
            self._application, expected_ver, transition
        )
        self._application = updated
        return StageMoveCommandResult(
            application=updated,
            transition=transition,
            from_stage=self._target_stage,
            to_stage=self._current_stage,
        )
