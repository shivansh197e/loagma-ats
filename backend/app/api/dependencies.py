from __future__ import annotations

from fastapi import Header

from app.application.facade.ats_facade import ApplicationAdminFacade
from app.config.container import build_container
from app.config.settings import get_settings


def get_facade() -> ApplicationAdminFacade:
    return build_container().facade


def get_admin_actor(
    x_admin_actor: str | None = Header(default=None, alias="X-Admin-Actor"),
) -> str:
    if x_admin_actor and x_admin_actor.strip():
        return x_admin_actor.strip()[:120]
    return get_settings().default_admin_actor
