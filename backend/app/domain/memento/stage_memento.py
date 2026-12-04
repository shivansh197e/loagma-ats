from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime


@dataclass(frozen=True)
class StageMemento:
    """Immutable snapshot of pre-transition stage state for Command undo."""

    application_id: str
    previous_stage_id: str
    previous_state_name: str
    previous_status: str
    previous_stage_entered_at: datetime
    captured_at: datetime
