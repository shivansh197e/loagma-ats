from __future__ import annotations

import os
from pathlib import Path
from threading import Lock


class AppSettings:
    """Thread-safe Singleton holding runtime paths and application limits."""

    _instance: AppSettings | None = None
    _lock: Lock = Lock()

    def __new__(cls) -> AppSettings:
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    inst = super().__new__(cls)
                    inst._init_settings()
                    cls._instance = inst
        return cls._instance

    def _init_settings(self) -> None:
        self.base_dir: Path = Path(__file__).resolve().parents[2]
        default_db = self.base_dir / "loagma_ats.db"
        self.database_url: str = os.getenv(
            "LOAGMA_DATABASE_URL", f"sqlite:///{default_db.as_posix()}"
        )
        self.resume_storage_dir: Path = Path(
            os.getenv("LOAGMA_RESUME_DIR", str(self.base_dir / "storage" / "resumes"))
        )
        self.max_resume_bytes: int = 10 * 1024 * 1024  # 10 MB
        self.default_admin_actor: str = "Arnav (Hiring Admin)"
        self.stale_stage_days: int = 7
        self.cors_origins: list[str] = [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ]


def get_settings() -> AppSettings:
    return AppSettings()
