import asyncio
import hashlib
import ipaddress
import re
import secrets
import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import (
    SignInRequiredException,
    TooManyAttemptsException,
    ValidationException,
)
from app.core.passwords import NOBODY, check_password, hash_password, password_problem
from app.models.login import Login, LoginAttempt, LoginSession

IDLE_LIMIT = timedelta(days=14)
TOTAL_LIMIT = timedelta(days=30)
SEEN_EVERY = timedelta(hours=1)

ATTEMPT_WINDOW = timedelta(minutes=15)
ATTEMPTS_PER_ADDRESS = 5
ATTEMPTS_IN_TOTAL = 100

LOGIN_ID = re.compile(r"[a-z0-9][a-z0-9._@-]{2,63}")


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8", "surrogatepass")).hexdigest()


def address_key(address: str | None) -> str:
    """One key per visitor. An IPv6 visitor owns a whole /64, so count that as one."""
    try:
        parsed = ipaddress.ip_address((address or "").strip())
    except ValueError:
        return "unknown"
    if isinstance(parsed, ipaddress.IPv6Address):
        if parsed.ipv4_mapped:
            return str(parsed.ipv4_mapped)
        return str(ipaddress.ip_network((parsed, 64), strict=False))
    return str(parsed)


class LoginService:
    @staticmethod
    async def set_login(db: AsyncSession, login_id: str, password: str) -> None:
        """Create the login, or replace it. Signs out every device."""
        login_id = login_id.strip().lower()
        if not LOGIN_ID.fullmatch(login_id):
            raise ValidationException(
                "A login ID is 3 to 64 characters: letters, digits, dot, dash, underscore or @."
            )
        if problem := password_problem(password, login_id):
            raise ValidationException(problem)
        login = await db.get(Login, 1)
        if login is None:
            db.add(Login(id=1, login_id=login_id, password_hash=hash_password(password)))
        else:
            login.login_id = login_id
            login.password_hash = hash_password(password)
        await db.execute(delete(LoginSession))
        await db.execute(delete(LoginAttempt))
        await db.commit()

    @staticmethod
    async def _take_attempt(db: AsyncSession, address: str) -> int | None:
        """Record this try, then count. Counting first would let parallel tries all pass.

        Too many tries from this address are refused outright. Too many in total only
        refuse a wrong password: the seconds to wait are returned, so strangers spread
        over many addresses cannot lock the owner out of their own journal.
        """
        now = datetime.now(UTC)
        attempt = LoginAttempt(id=str(uuid.uuid4()), address=address, attempted_at=now)
        await db.execute(
            delete(LoginAttempt).where(LoginAttempt.attempted_at < now - ATTEMPT_WINDOW)
        )
        db.add(attempt)
        await db.commit()
        for limit, scope, refuse in (
            (ATTEMPTS_PER_ADDRESS, LoginAttempt.address == address, True),
            (ATTEMPTS_IN_TOTAL, LoginAttempt.address.is_not(None), False),
        ):
            count, oldest = (
                await db.execute(
                    select(func.count(), func.min(LoginAttempt.attempted_at)).where(scope)
                )
            ).one()
            if count > limit:
                # A refused try does not count, or pressing again would extend the wait.
                await db.delete(attempt)
                await db.commit()
                wait = max(1, int((oldest + ATTEMPT_WINDOW - now).total_seconds()))
                if refuse:
                    raise TooManyAttemptsException(wait)
                return wait
        return None

    @staticmethod
    async def _start_session(db: AsyncSession, login: Login) -> str:
        now = datetime.now(UTC)
        token = secrets.token_urlsafe(32)
        await db.execute(
            delete(LoginSession).where(
                (LoginSession.created_at < now - TOTAL_LIMIT)
                | (LoginSession.last_seen_at < now - IDLE_LIMIT)
            )
        )
        db.add(
            LoginSession(
                token_hash=_token_hash(token), login_ref=login.id, created_at=now, last_seen_at=now
            )
        )
        return token

    @staticmethod
    async def sign_in(db: AsyncSession, login_id: str, password: str, address: str) -> str:
        """Return a new session token."""
        busy_for = await LoginService._take_attempt(db, address)
        login = (
            await db.execute(select(Login).where(Login.login_id == login_id.strip().lower()))
        ).scalar_one_or_none()
        stored = login.password_hash if login else NOBODY
        await db.rollback()  # Hold no connection while the slow check runs.
        if not await check_password(password, stored) or login is None:
            if busy_for is not None:
                raise TooManyAttemptsException(busy_for)
            raise SignInRequiredException("That login ID and password do not match.")
        # The password may have been changed while this one was being checked.
        login = await db.get(Login, 1, populate_existing=True, with_for_update=True)
        if login is None or login.password_hash != stored:
            raise SignInRequiredException("That login ID and password do not match.")
        token = await LoginService._start_session(db, login)
        await db.execute(delete(LoginAttempt).where(LoginAttempt.address == address))
        await db.commit()
        return token

    @staticmethod
    async def find_session(db: AsyncSession, token: str | None) -> Login | None:
        """The signed-in login for this cookie, or None when it is missing or has ended."""
        if not token:
            return None
        found = (
            await db.execute(
                select(LoginSession, Login)
                .join(Login, Login.id == LoginSession.login_ref)
                .where(LoginSession.token_hash == _token_hash(token))
            )
        ).one_or_none()
        if found is None:
            return None
        session, login = found
        now = datetime.now(UTC)
        seen = session.last_seen_at
        if now - session.created_at > TOTAL_LIMIT or now - seen > IDLE_LIMIT:
            return None
        if now - seen > SEEN_EVERY:
            session.last_seen_at = now
            await db.commit()
        return login

    @staticmethod
    async def sign_out(db: AsyncSession, token: str | None) -> None:
        if token:
            await db.execute(
                delete(LoginSession).where(LoginSession.token_hash == _token_hash(token))
            )
            await db.commit()

    @staticmethod
    async def change_password(
        db: AsyncSession, login: Login, current: str, new: str, address: str
    ) -> str:
        """Sign out every device and return a fresh session for this one."""
        # A stolen session must not allow endless guesses at the password.
        busy_for = await LoginService._take_attempt(db, address)
        stored = login.password_hash
        if not await check_password(current, stored):
            if busy_for is not None:
                raise TooManyAttemptsException(busy_for)
            raise ValidationException("The current password is wrong.")
        if problem := password_problem(new, login.login_id):
            raise ValidationException(problem)
        new_hash = await asyncio.to_thread(hash_password, new)
        fresh = await db.get(Login, 1, populate_existing=True, with_for_update=True)
        if fresh is None or fresh.password_hash != stored:
            raise SignInRequiredException()
        fresh.password_hash = new_hash
        await db.execute(delete(LoginSession))
        await db.execute(delete(LoginAttempt).where(LoginAttempt.address == address))
        token = await LoginService._start_session(db, fresh)
        await db.commit()
        return token
