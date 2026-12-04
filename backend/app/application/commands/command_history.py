from __future__ import annotations

from collections import OrderedDict, deque
from threading import Lock
from typing import Iterable

from app.application.commands.move_stage_command import MoveStageCommand


class CommandHistory:
    """Thread-safe bounded LRU + deque undo history per application."""

    def __init__(self, max_applications: int = 500, max_depth: int = 10) -> None:
        self._stacks: OrderedDict[str, deque[MoveStageCommand]] = OrderedDict()
        self._max_applications = max_applications
        self._max_depth = max_depth
        self._lock = Lock()

    def push(self, application_id: str, command: MoveStageCommand) -> None:
        with self._lock:
            stack = self._stacks.get(application_id)
            if stack is not None:
                self._stacks.move_to_end(application_id)
            else:
                if len(self._stacks) >= self._max_applications:
                    self._stacks.popitem(last=False)
                stack = deque(maxlen=self._max_depth)
                self._stacks[application_id] = stack
            stack.append(command)

    def peek(self, application_id: str) -> MoveStageCommand | None:
        with self._lock:
            stack = self._stacks.get(application_id)
            return stack[-1] if stack else None

    def pop(self, application_id: str) -> MoveStageCommand | None:
        with self._lock:
            stack = self._stacks.get(application_id)
            if not stack:
                return None
            cmd = stack.pop()
            if not stack:
                del self._stacks[application_id]
            else:
                self._stacks.move_to_end(application_id)
            return cmd

    def has_undo(self, application_id: str) -> bool:
        with self._lock:
            return bool(self._stacks.get(application_id))

    def get_undoable_ids(self, application_ids: Iterable[str]) -> set[str]:
        with self._lock:
            return {
                app_id for app_id in application_ids if self._stacks.get(app_id)
            }
