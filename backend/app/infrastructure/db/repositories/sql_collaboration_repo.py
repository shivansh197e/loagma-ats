from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import exists, func, select
from sqlalchemy.exc import IntegrityError

from app.domain.entities.collaboration import Note
from app.domain.entities.job import slugify
from app.domain.exceptions import ConflictError, NotFoundError
from app.domain.ids import new_uuid7
from app.infrastructure.db.database import DatabaseSessionFactory
from app.infrastructure.db.orm_models import (
    ApplicationORM,
    ApplicationTagORM,
    NoteORM,
    TagORM,
)
from app.infrastructure.db.repositories.sql_audit_repo import _escape_like


def _to_note(row: NoteORM) -> Note:
    return Note(
        id=row.id,
        applicant_id=row.applicant_id,
        application_id=row.application_id,
        author_name=row.author_name,
        body=row.body,
        is_pinned=row.is_pinned,
        created_at=row.created_at,
        edited_at=row.edited_at,
        deleted_at=row.deleted_at,
    )


class SqlCollaborationRepository:
    """Implements CollaborationRepository (notes & normalized tags)."""

    def __init__(self, db: DatabaseSessionFactory) -> None:
        self._db = db

    def create_note(self, note: Note) -> Note:
        with self._db.session_scope() as session:
            session.add(
                NoteORM(
                    id=note.id,
                    applicant_id=note.applicant_id,
                    application_id=note.application_id,
                    author_name=note.author_name,
                    body=note.body,
                    is_pinned=note.is_pinned,
                    created_at=note.created_at,
                )
            )
        return note

    def update_note(
        self, note_id: str, body: str | None, is_pinned: bool | None
    ) -> Note:
        with self._db.session_scope() as session:
            row = session.get(NoteORM, note_id)
            if row is None or row.deleted_at is not None:
                raise NotFoundError("Note not found.")
            if body is not None:
                row.body = body
                row.edited_at = datetime.now(timezone.utc)
            if is_pinned is not None:
                row.is_pinned = is_pinned
            session.flush()
            return _to_note(row)

    def soft_delete_note(self, note_id: str) -> None:
        with self._db.session_scope() as session:
            row = session.get(NoteORM, note_id)
            if row is None or row.deleted_at is not None:
                raise NotFoundError("Note not found.")
            row.deleted_at = datetime.now(timezone.utc)

    def list_tags(self, query: str | None = None) -> list[dict[str, Any]]:
        with self._db.session_scope() as session:
            stmt = select(TagORM).order_by(TagORM.name.asc())
            if query and query.strip():
                pattern = f"%{_escape_like(query.strip().lower())}%"
                stmt = stmt.where(func.lower(TagORM.name).like(pattern, escape="\\"))
            tags = session.scalars(stmt).all()
            if not tags:
                return []
            tag_ids = [t.id for t in tags]
            counts = dict(
                session.execute(
                    select(ApplicationTagORM.tag_id, func.count(ApplicationTagORM.application_id))
                    .where(ApplicationTagORM.tag_id.in_(tag_ids))
                    .group_by(ApplicationTagORM.tag_id)
                ).all()
            )
            return [
                {
                    "id": t.id,
                    "name": t.name,
                    "slug": t.slug,
                    "color_hex": t.color_hex,
                    "usage_count": counts.get(t.id, 0),
                    "created_at": t.created_at.isoformat(),
                }
                for t in tags
            ]

    def create_tag(self, name: str, color_hex: str) -> dict[str, Any]:
        slug = slugify(name)
        with self._db.session_scope() as session:
            existing = session.scalars(select(TagORM).where(TagORM.slug == slug)).first()
            if existing is None:
                now = datetime.now(timezone.utc)
                row = TagORM(
                    id=new_uuid7(),
                    name=name,
                    slug=slug,
                    color_hex=color_hex or "#4F46E5",
                    created_at=now,
                )
                try:
                    with session.begin_nested():
                        session.add(row)
                        session.flush()
                    return {
                        "id": row.id,
                        "name": row.name,
                        "slug": row.slug,
                        "color_hex": row.color_hex,
                        "usage_count": 0,
                        "created_at": row.created_at.isoformat(),
                    }
                except IntegrityError:
                    existing = session.scalars(
                        select(TagORM).where(TagORM.slug == slug)
                    ).first()
                    assert existing is not None

            usage_count = (
                session.scalar(
                    select(func.count(ApplicationTagORM.application_id)).where(
                        ApplicationTagORM.tag_id == existing.id
                    )
                )
                or 0
            )
            return {
                "id": existing.id,
                "name": existing.name,
                "slug": existing.slug,
                "color_hex": existing.color_hex,
                "usage_count": usage_count,
                "created_at": existing.created_at.isoformat(),
            }

    def delete_tag(self, tag_id: str, force: bool = False) -> None:
        with self._db.session_scope() as session:
            row = session.get(TagORM, tag_id)
            if row is None:
                raise NotFoundError("Tag not found.")
            if not force:
                in_use = session.scalar(
                    select(exists().where(ApplicationTagORM.tag_id == tag_id))
                )
                if in_use:
                    raise ConflictError(
                        "Tag is attached to applications. Pass ?force=true to delete.",
                        code="TAG_IN_USE",
                    )
            session.delete(row)

    def attach_tag(
        self, application_id: str, tag_id: str, actor_name: str
    ) -> list[dict[str, Any]]:
        with self._db.session_scope() as session:
            if session.get(ApplicationORM, application_id) is None:
                raise NotFoundError("Application not found.")
            if session.get(TagORM, tag_id) is None:
                raise NotFoundError("Tag not found.")
            existing = session.get(ApplicationTagORM, (application_id, tag_id))
            if existing is None:
                try:
                    with session.begin_nested():
                        session.add(
                            ApplicationTagORM(
                                application_id=application_id,
                                tag_id=tag_id,
                                tagged_by=actor_name,
                                tagged_at=datetime.now(timezone.utc),
                            )
                        )
                        session.flush()
                except IntegrityError:
                    pass
            rows = session.scalars(
                select(TagORM)
                .join(ApplicationTagORM, ApplicationTagORM.tag_id == TagORM.id)
                .where(ApplicationTagORM.application_id == application_id)
                .order_by(TagORM.name.asc())
            ).all()
            return [
                {
                    "id": t.id,
                    "name": t.name,
                    "slug": t.slug,
                    "color_hex": t.color_hex,
                }
                for t in rows
            ]

    def detach_tag(self, application_id: str, tag_id: str) -> None:
        with self._db.session_scope() as session:
            existing = session.get(ApplicationTagORM, (application_id, tag_id))
            if existing is not None:
                session.delete(existing)
