from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
import re


def normalize_email(email: str) -> str:
    return email.strip().lower()


def normalize_phone_e164(phone: str) -> str:
    digits = re.sub(r"[^\d+]", "", phone.strip())
    if not digits:
        return ""
    if digits.startswith("+"):
        return digits
    if len(digits) == 10:
        return f"+91{digits}"
    if digits.startswith("91") and len(digits) == 12:
        return f"+{digits}"
    return f"+{digits}"


@dataclass
class Applicant:
    id: str
    email_normalized: str
    email_raw: str
    full_name: str
    phone_e164: str
    phone_raw: str
    created_at: datetime
