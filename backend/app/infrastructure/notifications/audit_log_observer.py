from __future__ import annotations

import logging
from typing import Any

logger = logging.getLogger("loagma.audit")


class AuditLogObserver:
    """Observer recording structured application lifecycle audit events."""

    def on_event(self, event: Any) -> None:
        logger.info("domain_event=%s payload=%s", type(event).__name__, event)
