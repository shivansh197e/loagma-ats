from __future__ import annotations

from collections import defaultdict
from threading import Lock

from app.application.commands.move_stage_command import MoveStageCommand


class CommandHistory:
    """Thread-safe per-application undo stack for MoveStageCommand."""

    def __init__(self) -> None:
        self._stacks: dict[str, list[MoveStageCommand]] = defaultdict(list)
        self._lock = Lock()

    def push(self, application_id: str, command: MoveStageCommand) -> None:
        with self._lock:
            stack = self._stacks[application_id]
            stack.append(command)
            if len(stack) > 10:
                stack.pop(0)

    def pop(self, application_id: str) -> MoveStageCommand | None:
        with self._lock:
            stack = self._stacks.get(application_id)
            return stack.pop() if stack else None

    def has_undo(self, application_id: str) -> bool:
        with self._lock:
            return bool(self._stacks.get(application_id))
