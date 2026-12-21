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


async def domain_exception_handler(request: Request, exc: DomainException) -> JSONResponse:
    status_code = status.HTTP_400_BAD_REQUEST
    if isinstance(exc, NotFoundException):
        status_code = status.HTTP_404_NOT_FOUND
    elif isinstance(exc, DuplicateException):
        status_code = status.HTTP_409_CONFLICT

    return JSONResponse(
        status_code=status_code,
        content={
            "success": False,
            "data": None,
            "error": {
                "code": exc.code,
                "message": exc.message,
                "details": exc.details,
            },
            "meta": {
                "path": request.url.path,
                "method": request.method,
            },
        },
    )
