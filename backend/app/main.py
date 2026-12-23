import asyncio
import time
import uuid
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import IntegrityError

from app.api.v1.router import api_v1_router
from app.core.backup import keep_backed_up, sqlite_file
from app.core.config import get_settings
from app.core.database import DEMO_FILE, engine
from app.core.exceptions import DomainException, domain_exception_handler, error_body
from app.core.guard import guard
from app.core.logging import get_logger, setup_logging

setup_logging()
logger = get_logger("app.main")
settings = get_settings()
is_local = settings.APP_MODE == "local"

if DEMO_FILE:
    from app.demo import build_demo

    build_demo(DEMO_FILE)


@asynccontextmanager
async def lifespan(app: FastAPI):
    logger.info(f"Starting {settings.PROJECT_NAME} in [{settings.APP_MODE}] mode")
    database = None if DEMO_FILE else sqlite_file(settings.DATABASE_URL)
    backups = (
        asyncio.create_task(keep_backed_up(database, settings.BACKUP_KEEP)) if database else None
    )
    yield
    if backups:
        backups.cancel()
        with suppress(asyncio.CancelledError):
            await backups
    await engine.dispose()
    logger.info(f"Shutting down {settings.PROJECT_NAME}")


app = FastAPI(
    title=settings.PROJECT_NAME,
    version="0.1.0",
    description="Production-grade Trading Analytics and Journal API",
    lifespan=lifespan,
    # The API's own documentation is for the developer's computer.
    docs_url="/docs" if is_local else None,
    redoc_url="/redoc" if is_local else None,
    openapi_url=f"{settings.API_V1_STR}/openapi.json" if is_local else None,
)

# Online, the page and the API share one address, so no other site needs access.
if is_local:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

app.middleware("http")(guard)


# Request ID & Timing Middleware
@app.middleware("http")
async def request_middleware(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID", str(uuid.uuid4()))
    request.state.request_id = request_id
    start_time = time.perf_counter()

    response = await call_next(request)

    duration_ms = round((time.perf_counter() - start_time) * 1000, 2)
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Response-Time-MS"] = str(duration_ms)

    # Add security headers
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Cache-Control"] = "private, no-store"

    logger.info(
        f"{request.method} {request.scope['path']} - status={response.status_code} duration={duration_ms}ms req_id={request_id}"
    )
    return response


# Register Exception Handlers
app.add_exception_handler(DomainException, domain_exception_handler)


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = []
    for err in exc.errors():
        field = " -> ".join(str(loc) for loc in err.get("loc", []))
        errors.append({"field": field, "issue": err.get("msg", "Invalid value")})

    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={
            "success": False,
            "data": None,
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Request payload validation failed",
                "details": errors,
            },
            "meta": {
                "path": request.scope["path"],
                "method": request.method,
            },
        },
    )


@app.exception_handler(IntegrityError)
async def conflict_handler(request: Request, exc: IntegrityError):
    """Two requests saved the same thing at once. The first one won."""
    logger.warning(f"Conflict on {request.method} {request.scope['path']}: {type(exc.orig).__name__}")
    return JSONResponse(
        status_code=status.HTTP_409_CONFLICT,
        content=error_body(
            request, "CONFLICT", "This was changed just now by another request. Try again."
        ),
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    logger.exception(f"Unhandled exception on {request.method} {request.scope['path']}: {str(exc)}")
    return JSONResponse(
        headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"},
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={
            "success": False,
            "data": None,
            "error": {
                "code": "INTERNAL_SERVER_ERROR",
                "message": "An unexpected server error occurred",
                "details": [{"issue": str(exc)}] if settings.DEBUG else [],
            },
            "meta": {
                "path": request.scope["path"],
                "method": request.method,
            },
        },
    )


# Mount API V1 Router
app.include_router(api_v1_router, prefix=settings.API_V1_STR)


@app.get("/")
async def root():
    return {
        "service": settings.PROJECT_NAME,
        "version": "0.1.0",
        **({"docs": "/docs"} if is_local else {}),
        "health": f"{settings.API_V1_STR}/health",
    }
