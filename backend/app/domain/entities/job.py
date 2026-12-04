from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from enum import Enum
import re


class JobStatus(str, Enum):
    OPEN = "OPEN"
    PAUSED = "PAUSED"
    CLOSED = "CLOSED"
    ARCHIVED = "ARCHIVED"


def slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.strip().lower()).strip("-")
    return slug or "item"


@dataclass
class Job:
    id: str
    slug: str
    title: str
    department: str
    status: JobStatus
    description: str
    created_at: datetime
