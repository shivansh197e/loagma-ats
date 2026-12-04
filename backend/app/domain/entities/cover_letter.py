from __future__ import annotations

from abc import ABC, abstractmethod


class CoverLetter(ABC):
    """Abstract cover letter supporting the Null Object pattern."""

    @abstractmethod
    def has_content(self) -> bool:
        ...

    @abstractmethod
    def get_display_text(self) -> str:
        ...

    @abstractmethod
    def raw_value(self) -> str | None:
        ...


class TextCoverLetter(CoverLetter):
    def __init__(self, text: str) -> None:
        self._text = text.strip()

    def has_content(self) -> bool:
        return bool(self._text)

    def get_display_text(self) -> str:
        return self._text

    def raw_value(self) -> str | None:
        return self._text


class NoOpCoverLetter(CoverLetter):
    """Null Object representing an omitted cover letter without None-check sprawl."""

    def has_content(self) -> bool:
        return False

    def get_display_text(self) -> str:
        return "No cover letter submitted."

    def raw_value(self) -> str | None:
        return None


def make_cover_letter(text: str | None) -> CoverLetter:
    if text is not None and text.strip():
        return TextCoverLetter(text)
    return NoOpCoverLetter()
