from __future__ import annotations

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routers import (
    applications_router,
    collaboration_router,
    email_logs_router,
    jobs_router,
    public_intake_router,
)
from app.config.container import build_container
from app.config.settings import get_settings
from app.domain.exceptions import DomainError


@asynccontextmanager
async def lifespan(_app: FastAPI):
    build_container()
    yield


def create_app() -> FastAPI:
    settings = get_settings()
    application = FastAPI(
        title="Loagma ATS — Job Applications Admin System",
        version="1.0.0",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.exception_handler(DomainError)
    async def domain_error_handler(_request: Request, exc: DomainError) -> JSONResponse:
        return JSONResponse(
            status_code=exc.http_status,
            content={"error": {"code": exc.code, "message": exc.message}},
        )

    @application.get("/api/v1/health")
    def health():
        return {"status": "ok", "actor": settings.default_admin_actor}

    api_prefix = "/api/v1"
    application.include_router(public_intake_router.router, prefix=api_prefix)
    application.include_router(jobs_router.router, prefix=api_prefix)
    application.include_router(applications_router.router, prefix=api_prefix)
    application.include_router(collaboration_router.router, prefix=api_prefix)
    application.include_router(email_logs_router.router, prefix=api_prefix)

    return application


app = create_app()
