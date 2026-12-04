from __future__ import annotations


class DomainError(Exception):
    """Base domain error mapped cleanly to HTTP responses by the API layer."""

    def __init__(self, code: str, message: str, http_status: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.http_status = http_status


class ValidationDomainError(DomainError):
    def __init__(self, message: str, code: str = "VALIDATION_ERROR") -> None:
        super().__init__(code=code, message=message, http_status=422)


class NotFoundError(DomainError):
    def __init__(self, message: str, code: str = "NOT_FOUND") -> None:
        super().__init__(code=code, message=message, http_status=404)


class DuplicateApplicationError(DomainError):
    def __init__(self, message: str, code: str = "DUPLICATE_ACTIVE_APPLICATION") -> None:
        super().__init__(code=code, message=message, http_status=409)


class OptimisticLockError(DomainError):
    def __init__(
        self,
        message: str = "Application was modified concurrently. Refresh and retry.",
        code: str = "VERSION_CONFLICT",
    ) -> None:
        super().__init__(code=code, message=message, http_status=409)


class ConflictError(DomainError):
    def __init__(self, message: str, code: str = "CONFLICT") -> None:
        super().__init__(code=code, message=message, http_status=409)


class InvalidStageTransitionError(DomainError):
    def __init__(
        self, message: str, code: str = "INVALID_STAGE_TRANSITION", http_status: int = 400
    ) -> None:
        super().__init__(code=code, message=message, http_status=http_status)
