from typing import Literal

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import NotFoundException
from app.core.guard import SESSION_COOKIE, visitor_address
from app.core.passwords import MAX_LENGTH
from app.schemas.common import APIResponse
from app.services.login_service import TOTAL_LIMIT, LoginService

router = APIRouter(prefix="/auth", tags=["Login"])
settings = get_settings()


class SessionState(BaseModel):
    mode: Literal["local", "private", "demo"]
    signed_in: bool
    login_id: str | None = None
    max_upload_bytes: int


class SignIn(BaseModel):
    login_id: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=MAX_LENGTH)


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=MAX_LENGTH)
    new_password: str = Field(min_length=1, max_length=MAX_LENGTH)


def private_only() -> None:
    if settings.APP_MODE != "private":
        raise NotFoundException("There is no login here.")


def _state(login_id: str | None) -> APIResponse[SessionState]:
    return APIResponse(
        success=True,
        data=SessionState(
            mode=settings.APP_MODE,
            signed_in=login_id is not None or settings.APP_MODE != "private",
            login_id=login_id,
            max_upload_bytes=settings.MAX_UPLOAD_SIZE_BYTES,
        ),
    )


def _keep(response: Response, token: str) -> None:
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=int(TOTAL_LIMIT.total_seconds()),
        path="/",
        secure=True,
        httponly=True,
        samesite="strict",
    )


@router.get("/session", response_model=APIResponse[SessionState])
async def get_session(request: Request, db: AsyncSession = Depends(get_db)):
    """Tells the page whether to show the journal or the sign-in form."""
    if settings.APP_MODE != "private":
        return _state(None)
    login = await LoginService.find_session(db, request.cookies.get(SESSION_COOKIE))
    return _state(login.login_id if login else None)


@router.post(
    "/login", response_model=APIResponse[SessionState], dependencies=[Depends(private_only)]
)
async def sign_in(
    data: SignIn, request: Request, response: Response, db: AsyncSession = Depends(get_db)
):
    token = await LoginService.sign_in(db, data.login_id, data.password, visitor_address(request))
    # The device's earlier session, if any, is replaced.
    await LoginService.sign_out(db, request.cookies.get(SESSION_COOKIE))
    _keep(response, token)
    return _state(data.login_id.strip().lower())


@router.post("/logout", response_model=APIResponse[dict], dependencies=[Depends(private_only)])
async def sign_out(request: Request, response: Response, db: AsyncSession = Depends(get_db)):
    await LoginService.sign_out(db, request.cookies.get(SESSION_COOKIE))
    response.delete_cookie(SESSION_COOKIE, path="/", secure=True, httponly=True, samesite="strict")
    return APIResponse(success=True, data={"signed_out": True})


@router.post("/password", response_model=APIResponse[dict], dependencies=[Depends(private_only)])
async def change_password(
    data: PasswordChange, request: Request, response: Response, db: AsyncSession = Depends(get_db)
):
    token = await LoginService.change_password(
        db,
        request.state.login,
        data.current_password,
        data.new_password,
        visitor_address(request),
    )
    _keep(response, token)
    return APIResponse(success=True, data={"changed": True})
