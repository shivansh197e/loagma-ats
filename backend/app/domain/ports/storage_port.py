from __future__ import annotations

from typing import Callable, Protocol

from app.domain.entities.collaboration import ResumePreview, StoredFileMeta

SampleResumeGenerator = Callable[[str, str, str, str], bytes]


class ResumeStoragePort(Protocol):
    """Port abstracting binary PDF storage (local FS locally, S3/GCS at scale)."""

    def save(self, filename: str, content: bytes) -> StoredFileMeta:
        ...

    def read_preview(self, resume_file_id: str, storage_key: str, filename: str, mime_type: str) -> ResumePreview:
        ...
