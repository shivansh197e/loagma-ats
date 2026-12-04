from __future__ import annotations

from collections import OrderedDict
from threading import Lock

from app.domain.entities.collaboration import ResumePreview, StoredFileMeta
from app.domain.exceptions import ValidationDomainError
from app.domain.ports.storage_port import ResumeStoragePort


class ResumePreviewProxy(ResumeStoragePort):
    """Byte-capped LRU Caching and MIME-guarding Proxy wrapping LocalFileSystemAdapter."""

    def __init__(
        self,
        inner: ResumeStoragePort,
        max_entries: int = 64,
        max_bytes: int = 64 * 1024 * 1024,
    ) -> None:
        self._inner = inner
        self._max_entries = max_entries
        self._max_bytes = max_bytes
        self._current_bytes = 0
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

        size = len(preview.content)
        if size <= self._max_bytes // 4:
            with self._lock:
                if resume_file_id in self._cache:
                    old = self._cache.pop(resume_file_id)
                    self._current_bytes -= len(old.content)
                while self._cache and (
                    len(self._cache) >= self._max_entries
                    or self._current_bytes + size > self._max_bytes
                ):
                    _, evicted = self._cache.popitem(last=False)
                    self._current_bytes -= len(evicted.content)
                self._cache[resume_file_id] = preview
                self._current_bytes += size
        return preview
