from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any


class Command(ABC):
    """Command pattern interface supporting execute and undo."""

    @abstractmethod
    def execute(self) -> Any:
        ...

    @abstractmethod
    def undo(self) -> Any:
        ...
