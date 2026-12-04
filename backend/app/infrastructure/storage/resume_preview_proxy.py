from __future__ import annotations

from collections import OrderedDict
from threading import Lock

from app.domain.entities.collaboration import ResumePreview, StoredFileMeta
from app.domain.exceptions import ValidationDomainError
from app.domain.ports.storage_port import ResumeStoragePort


class ResumePreviewProxy(ResumeStoragePort):
    """Caching and MIME-guarding Proxy wrapping LocalFileSystemAdapter."""

    def __init__(self, inner: ResumeStoragePort, cache_capacity: int = 64) -> None:
        self._inner = inner
        self._capacity = cache_capacity
        self._cache: OrderedDict[str, ResumePreview] = OrderedDict()
        self._lock = Lock()

    def save(self, filename: str, content: bytes) -> StoredFileMeta:
        return self._inner.save(filename, content)

    def read_preview(
        self, resume_file_id: str, storage_key: str, filename: str, mime_type: str
    ) -> ResumePreview:
        if mime_type != "application/pdf":
            raise ValidationDomainError("Unsupported resume MIME type for inline preview.")
        with self._lock:
            cached = self._cache.get(resume_file_id)
            if cached is not None:
                self._cache.move_to_end(resume_file_id)
                return cached

        preview = self._inner.read_preview(resume_file_id, storage_key, filename, mime_type)
        if not preview.content.startswith(b"%PDF-"):
            raise ValidationDomainError("Stored file failed PDF signature check.")

        with self._lock:
            self._cache[resume_file_id] = preview
            if len(self._cache) > self._capacity:
                self._cache.popitem(last=False)
        return preview
