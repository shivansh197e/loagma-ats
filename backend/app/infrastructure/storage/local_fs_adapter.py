from __future__ import annotations

import hashlib
from pathlib import Path
import re
import zlib

from app.domain.entities.collaboration import ResumePreview, StoredFileMeta
from app.domain.exceptions import NotFoundError, ValidationDomainError
from app.domain.ports.storage_port import ResumeStoragePort


def _extract_pdf_text(content: bytes) -> str:
    """Lightweight stdlib PDF text extractor for search indexing without heavy native deps."""
    chunks: list[str] = []
    # Decompress FlateDecode streams when possible (covers fpdf2 & standard PDFs)
    for match in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", content, re.DOTALL):
        raw_stream = match.group(1)
        try:
            data = zlib.decompress(raw_stream)
        except Exception:
            data = raw_stream
        for lit in re.finditer(rb"\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*T[jJ]", data):
            text = lit.group(1).decode("latin-1", errors="ignore")
            text = text.replace("\\(", "(").replace("\\)", ")").replace("\\\\", "\\")
            if text.strip():
                chunks.append(text.strip())
    if not chunks:
        # Fallback: extract readable ASCII tokens
        ascii_runs = re.findall(rb"[A-Za-z0-9@.+_-]{3,}", content)
        chunks = [r.decode("ascii", errors="ignore") for r in ascii_runs[:200]]
    return " ".join(chunks)[:16000]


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
            target.write_bytes(content)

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
