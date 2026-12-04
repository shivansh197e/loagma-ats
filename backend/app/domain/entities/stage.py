from __future__ import annotations

from dataclasses import dataclass
from enum import Enum


class StageType(str, Enum):
    APPLIED = "APPLIED"
    ACTIVE = "ACTIVE"
    HIRED = "HIRED"
    REJECTED = "REJECTED"
    WITHDRAWN = "WITHDRAWN"


@dataclass
class PipelineStage:
    id: str
    job_id: str
    name: str
    slug: str
    position: int
    stage_type: StageType
    is_terminal: bool
    is_archived: bool = False
    auto_email_template: str | None = None
