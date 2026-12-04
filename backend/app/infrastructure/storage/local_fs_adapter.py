from __future__ import annotations

import hashlib
import os
from pathlib import Path
import re
import tempfile
import zlib

from app.domain.entities.collaboration import ResumePreview, StoredFileMeta
from app.domain.exceptions import NotFoundError, ValidationDomainError
from app.domain.ports.storage_port import ResumeStoragePort

_STREAM_RE = re.compile(rb"stream\r?\n(.*?)\r?\nendstream", re.DOTALL)
_TJ_RE = re.compile(rb"\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*T[jJ]")
_ASCII_RE = re.compile(rb"[A-Za-z0-9@.+_-]{3,}")
_MAX_EXTRACTED_CHARS = 16000
_MAX_DECOMPRESSED_BYTES = 65536


def _extract_pdf_text(content: bytes) -> str:
    """Bounded stdlib PDF text extractor preventing zlib zip-bombs."""
    chunks: list[str] = []
    total_chars = 0

    for match in _STREAM_RE.finditer(content):
        if total_chars >= _MAX_EXTRACTED_CHARS:
            break
        raw_stream = match.group(1)
        try:
            decomp = zlib.decompressobj()
            data = decomp.decompress(raw_stream, _MAX_DECOMPRESSED_BYTES)
        except Exception:
            data = raw_stream[:_MAX_DECOMPRESSED_BYTES]

        for lit in _TJ_RE.finditer(data):
            text = lit.group(1).decode("latin-1", errors="ignore")
            text = text.replace("\\(", "(").replace("\\)", ")").replace("\\\\", "\\").strip()
            if text:
                chunks.append(text)
                total_chars += len(text) + 1
                if total_chars >= _MAX_EXTRACTED_CHARS:
                    break

    if not chunks:
        for run in _ASCII_RE.finditer(content[:_MAX_DECOMPRESSED_BYTES]):
            token = run.group(0).decode("ascii", errors="ignore")
            chunks.append(token)
            total_chars += len(token) + 1
            if total_chars >= _MAX_EXTRACTED_CHARS or len(chunks) >= 200:
                break

    return " ".join(chunks)[:_MAX_EXTRACTED_CHARS]


class LocalFileSystemAdapter(ResumeStoragePort):
    """Content-addressed local disk storage mirroring S3 object-key semantics."""

    def __init__(self, root_dir: Path) -> None:
        self._root = root_dir.resolve()
        self._root.mkdir(parents=True, exist_ok=True)

    def _resolve_key(self, storage_key: str) -> Path:
        candidate = (self._root / storage_key).resolve()
        try:
            candidate.relative_to(self._root)
        except ValueError as exc:
            raise ValidationDomainError("Invalid resume storage key.") from exc
        return candidate

    def save(self, filename: str, content: bytes) -> StoredFileMeta:
        if not content.startswith(b"%PDF-"):
            raise ValidationDomainError("Only valid PDF resumes are accepted.")
        sha = hashlib.sha256(content).hexdigest()
        storage_key = f"{sha[0:2]}/{sha[2:4]}/{sha}.pdf"
        target = self._resolve_key(storage_key)
        target.parent.mkdir(parents=True, exist_ok=True)
        if not target.exists():
            fd, tmp_name = tempfile.mkstemp(dir=target.parent, suffix=".tmp")
            try:
                with os.fdopen(fd, "wb") as handle:
                    handle.write(content)
                os.replace(tmp_name, target)
            except Exception:
                if os.path.exists(tmp_name):
                    os.unlink(tmp_name)
                raise

        safe_name = Path(filename or "resume.pdf").name[:200] or "resume.pdf"
        return StoredFileMeta(
            sha256_hex=sha,
            original_filename=safe_name,
            mime_type="application/pdf",
            size_bytes=len(content),
            storage_backend="local_fs",
            storage_key=storage_key,
            extracted_text=_extract_pdf_text(content),
        )

    def read_preview(
        self, resume_file_id: str, storage_key: str, filename: str, mime_type: str
    ) -> ResumePreview:
        path = self._resolve_key(storage_key)
        if not path.is_file():
            raise NotFoundError("Stored resume PDF was not found on disk.")
        data = path.read_bytes()
        return ResumePreview(
            resume_file_id=resume_file_id,
            filename=filename,
            mime_type=mime_type,
            size_bytes=len(data),
            content=data,
        )
