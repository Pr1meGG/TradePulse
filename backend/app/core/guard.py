"""Decides who may reach the API. Runs before a request body is read.

Everything is refused unless allowed here, so a new endpoint starts out protected.
"""

from urllib.parse import urlsplit

from fastapi import Request
from fastapi.responses import JSONResponse

from app.core import database
from app.core.config import get_settings
from app.core.exceptions import error_body
from app.services.login_service import LoginService, address_key

SESSION_COOKIE = "__Host-tradepulse"
READS = {"GET", "HEAD"}
SMALL_BODY = 16 * 1024

settings = get_settings()
AUTH = f"{settings.API_V1_STR}/auth"
# Reachable without a session in private mode.
OPEN = {
    ("GET", f"{settings.API_V1_STR}/health"),
    ("GET", f"{AUTH}/session"),
    ("POST", f"{AUTH}/login"),
}


def visitor_address(request: Request) -> str:
    # Vercel overwrites this header, so a visitor cannot fake it there. Elsewhere anyone could.
    if settings.VERCEL:
        return address_key(request.headers.get("x-forwarded-for", "").split(",")[0])
    return address_key(request.client.host if request.client else None)


def is_same_site(request: Request) -> bool:
    """True when the app's own page sent this. A browser does not let another page fake it."""
    if site := request.headers.get("sec-fetch-site"):
        return site == "same-origin"
    try:
        origin = urlsplit(request.headers.get("origin", "")).netloc
    except ValueError:  # Not an address at all.
        return False
    return bool(origin) and origin == request.headers.get("host")


def refuse(request: Request, status_code: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status_code, content=error_body(request, code, message))


async def guard(request: Request, call_next):
    if settings.APP_MODE == "local":
        return await call_next(request)

    path = request.scope["path"]
    is_read = request.method in READS

    if settings.APP_MODE == "demo":
        if not is_read:
            return refuse(
                request, 403, "DEMO_READ_ONLY", "This is a demo, so changes are not saved."
            )
        return await call_next(request)

    if not is_read and not is_same_site(request):
        return refuse(request, 403, "CROSS_SITE", "This request did not come from the app.")

    if path.startswith(AUTH) and not is_read:
        # Count what arrives. A request can leave out its length, or lie about it.
        body = b""
        async for chunk in request.stream():
            body += chunk
            if len(body) > SMALL_BODY:
                return refuse(request, 413, "TOO_LARGE", "The request is too large.")
        request._body = body  # Where Starlette looks for a body that was already read.

    if (request.method, path) not in OPEN:
        async with database.AsyncSessionLocal() as db:
            login = await LoginService.find_session(db, request.cookies.get(SESSION_COOKIE))
        if login is None:
            return refuse(request, 401, "SIGN_IN_REQUIRED", "Sign in to continue.")
        request.state.login = login
    return await call_next(request)
