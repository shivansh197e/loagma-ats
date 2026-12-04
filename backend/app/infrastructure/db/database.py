from __future__ import annotations

from contextlib import contextmanager
from threading import Lock
from typing import Iterator

from sqlalchemy import Engine, create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config.settings import get_settings


class Base(DeclarativeBase):
    pass


class DatabaseSessionFactory:
    """Thread-safe Singleton owning the SQLAlchemy Engine and SessionMaker."""

    _instance: DatabaseSessionFactory | None = None
    _lock: Lock = Lock()

    def __new__(cls) -> DatabaseSessionFactory:
        if cls._instance is None:
            with cls._lock:
                if cls._instance is None:
                    inst = super().__new__(cls)
                    inst._init_db()
                    cls._instance = inst
        return cls._instance

    def _init_db(self) -> None:
        settings = get_settings()
        self.is_sqlite: bool = settings.database_url.startswith("sqlite")
        connect_args = {"check_same_thread": False} if self.is_sqlite else {}
        self.engine: Engine = create_engine(
            settings.database_url,
            connect_args=connect_args,
            future=True,
            pool_pre_ping=True,
        )
        if self.is_sqlite:
            @event.listens_for(self.engine, "connect")
            def _set_sqlite_pragmas(dbapi_conn, _conn_record) -> None:
                cursor = dbapi_conn.cursor()
                cursor.execute("PRAGMA foreign_keys = ON;")
                cursor.execute("PRAGMA journal_mode = WAL;")
                cursor.execute("PRAGMA synchronous = NORMAL;")
                cursor.execute("PRAGMA cache_size = -64000;")
                cursor.execute("PRAGMA temp_store = MEMORY;")
                cursor.execute("PRAGMA busy_timeout = 5000;")
                cursor.close()

        self._session_factory = sessionmaker(
            bind=self.engine,
            autoflush=False,
            autocommit=False,
            expire_on_commit=False,
            future=True,
        )

    def create_schema(self) -> None:
        from app.infrastructure.db import orm_models  # noqa: F401
        Base.metadata.create_all(bind=self.engine)
        if self.is_sqlite:
            with self.engine.begin() as conn:
                conn.execute(
                    text(
                        "CREATE VIRTUAL TABLE IF NOT EXISTS application_search_fts USING fts5("
                        "application_id UNINDEXED, full_name, email, phone, cover_letter, extracted_text"
                        ")"
                    )
                )

    @contextmanager
    def session_scope(self) -> Iterator[Session]:
        session = self._session_factory()
        try:
            yield session
            session.commit()
        except Exception:
            session.rollback()
            raise
        finally:
            session.close()


def get_db_factory() -> DatabaseSessionFactory:
    return DatabaseSessionFactory()
