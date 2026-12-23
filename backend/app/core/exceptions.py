from typing import Any

from fastapi import Request, status
from fastapi.responses import JSONResponse


class DomainException(Exception):
    """Base domain exception."""

    def __init__(
        self, message: str, code: str = "DOMAIN_ERROR", details: list[dict[str, Any]] | None = None
    ):
        super().__init__(message)
        self.message = message
        self.code = code
        self.details = details or []


class NotFoundException(DomainException):
    def __init__(
        self, message: str = "Resource not found", details: list[dict[str, Any]] | None = None
    ):
        super().__init__(message=message, code="NOT_FOUND", details=details)


class ValidationException(DomainException):
    def __init__(
        self, message: str = "Validation failed", details: list[dict[str, Any]] | None = None
    ):
        super().__init__(message=message, code="VALIDATION_ERROR", details=details)


class DuplicateException(DomainException):
    def __init__(
        self,
        message: str = "Duplicate resource detected",
        details: list[dict[str, Any]] | None = None,
    ):
        super().__init__(message=message, code="DUPLICATE_ERROR", details=details)


class IngestionException(DomainException):
    def __init__(
        self, message: str = "Ingestion failed", details: list[dict[str, Any]] | None = None
    ):
        super().__init__(message=message, code="INGESTION_ERROR", details=details)


class SignInRequiredException(DomainException):
    def __init__(self, message: str = "Sign in to continue."):
        super().__init__(message=message, code="SIGN_IN_REQUIRED")


class TooManyAttemptsException(DomainException):
    def __init__(self, retry_after: int):
        self.retry_after = retry_after
        minutes = -(-retry_after // 60)
        super().__init__(
            message=f"Too many tries. Wait {minutes} minute{'s' if minutes != 1 else ''}, then try again.",
            code="TOO_MANY_ATTEMPTS",
        )


def error_body(
    request: Request, code: str, message: str, details: list[dict[str, Any]] | None = None
) -> dict[str, Any]:
    return {
        "success": False,
        "data": None,
        "error": {"code": code, "message": message, "details": details or []},
        "meta": {"path": request.scope["path"], "method": request.method},
    }


async def domain_exception_handler(request: Request, exc: DomainException) -> JSONResponse:
    status_code = status.HTTP_400_BAD_REQUEST
    headers = None
    if isinstance(exc, NotFoundException):
        status_code = status.HTTP_404_NOT_FOUND
    elif isinstance(exc, DuplicateException):
        status_code = status.HTTP_409_CONFLICT
    elif isinstance(exc, SignInRequiredException):
        status_code = status.HTTP_401_UNAUTHORIZED
    elif isinstance(exc, TooManyAttemptsException):
        status_code = status.HTTP_429_TOO_MANY_REQUESTS
        headers = {"Retry-After": str(exc.retry_after)}

    return JSONResponse(
        status_code=status_code,
        content=error_body(request, exc.code, exc.message, exc.details),
        headers=headers,
    )
