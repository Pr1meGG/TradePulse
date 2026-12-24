"""The login, its limits, and what a visitor without one can reach."""

import asyncio
from datetime import UTC, datetime, timedelta

import pytest
from httpx import ASGITransport, AsyncClient
from sqlalchemy import func, select, update

from app.core import database
from app.core.config import get_settings
from app.core.guard import OPEN, SESSION_COOKIE
from app.core.passwords import NOBODY, hash_password, password_matches
from app.main import app
from app.models import Login, LoginAttempt, LoginSession
from app.services.login_service import IDLE_LIMIT, TOTAL_LIMIT, LoginService, address_key

LOGIN = {"login_id": "test.trader", "password": "made-up words 42"}
OWN_PAGE = {"Sec-Fetch-Site": "same-origin"}


@pytest.fixture
async def private(client, db_session, monkeypatch):
    """The app in private mode with one login, over https as a browser would see it."""
    monkeypatch.setattr(get_settings(), "APP_MODE", "private")
    sessions = database.async_sessionmaker(db_session.bind, expire_on_commit=False)
    monkeypatch.setattr(database, "AsyncSessionLocal", sessions)
    await LoginService.set_login(db_session, **LOGIN)
    async with AsyncClient(
        transport=ASGITransport(app=app), base_url="https://testserver", headers=OWN_PAGE
    ) as c:
        yield c


async def sign_in(client: AsyncClient, **changes):
    return await client.post("/api/v1/auth/login", json={**LOGIN, **changes})


def routes():
    for route in app.routes:
        for method in getattr(route, "methods", None) or ():
            yield method, route.path


async def test_every_route_needs_a_session(private):
    checked = 0
    for method, path in routes():
        if (method, path) in OPEN:
            continue
        reply = await private.request(method, path.replace("{", "").replace("}", ""))
        assert reply.status_code == 401, (method, path)
        checked += 1
    assert checked > 30
    assert (await private.get("/api/v1/nothing-here")).status_code == 401
    assert {path for _, path in OPEN} == {
        "/api/v1/health",
        "/api/v1/auth/session",
        "/api/v1/auth/login",
    }


async def test_sign_in_use_and_sign_out(private):
    before = (await private.get("/api/v1/auth/session")).json()["data"]
    assert (before["mode"], before["signed_in"], before["login_id"]) == ("private", False, None)

    reply = await sign_in(private, login_id=" Test.Trader ")
    assert reply.status_code == 200
    cookie = reply.headers["set-cookie"]
    assert cookie.startswith(f"{SESSION_COOKIE}=")
    for part in ("HttpOnly", "Secure", "SameSite=strict", "Path=/"):
        assert part in cookie
    assert "Domain" not in cookie

    listed = await private.get("/api/v1/accounts")
    assert listed.status_code == 200
    assert listed.headers["cache-control"] == "private, no-store"
    assert (await private.get("/api/v1/auth/session")).json()["data"]["signed_in"]

    token = private.cookies[SESSION_COOKIE]
    assert (await private.post("/api/v1/auth/logout")).status_code == 200
    # The old cookie is dead on the server, not only forgotten by the browser.
    private.cookies.set(SESSION_COOKIE, token, domain="testserver")
    assert (await private.get("/api/v1/accounts")).status_code == 401


async def test_the_database_holds_no_usable_secret(private, db_session):
    await sign_in(private)
    token = private.cookies[SESSION_COOKIE]
    stored = (await db_session.execute(select(LoginSession.token_hash))).scalar_one()
    login = await db_session.get(Login, 1)
    assert token != stored
    assert LOGIN["password"] not in login.password_hash
    assert password_matches(LOGIN["password"], login.password_hash)


async def test_wrong_id_and_wrong_password_look_the_same(private):
    wrong_password = await sign_in(private, password="not the password")
    wrong_id = await sign_in(private, login_id="someone.else")
    assert wrong_password.status_code == wrong_id.status_code == 401
    assert wrong_password.json() == wrong_id.json()
    assert NOBODY.split("$")[:4] == hash_password("x").split("$")[:4]
    assert not password_matches("", NOBODY)


async def test_five_tries_then_wait(private, db_session):
    for _ in range(5):
        assert (await sign_in(private, password="wrong")).status_code == 401
    blocked = await sign_in(private)  # Even the right password has to wait.
    assert blocked.status_code == 429
    assert 0 < int(blocked.headers["retry-after"]) <= 15 * 60
    # A refused try is not recorded, so trying again does not extend the wait.
    count = select(func.count()).select_from(LoginAttempt)
    assert (await db_session.execute(count)).scalar() == 5

    await db_session.execute(
        update(LoginAttempt).values(attempted_at=datetime.now(UTC) - timedelta(minutes=16))
    )
    await db_session.commit()
    assert (await sign_in(private)).status_code == 200
    assert (await db_session.execute(count)).scalar() == 0


@pytest.mark.parametrize("field", ["last_seen_at", "created_at"])
async def test_a_session_ends(private, db_session, field):
    await sign_in(private)
    limit = IDLE_LIMIT if field == "last_seen_at" else TOTAL_LIMIT

    async def set_age(age: timedelta) -> int:
        aged = {field: datetime.now(UTC) - age}
        await db_session.execute(update(LoginSession).values(aged))
        await db_session.commit()
        return (await private.get("/api/v1/accounts")).status_code

    assert await set_age(limit - timedelta(minutes=5)) == 200
    assert await set_age(limit + timedelta(minutes=5)) == 401


async def test_changing_the_password_signs_out_other_devices(private):
    await sign_in(private)
    other = AsyncClient(
        transport=ASGITransport(app=app), base_url="https://testserver", headers=OWN_PAGE
    )
    await sign_in(other)
    change = {"current_password": LOGIN["password"], "new_password": "another made-up 77"}

    wrong = await private.post("/api/v1/auth/password", json={**change, "current_password": "no"})
    weak = await private.post("/api/v1/auth/password", json={**change, "new_password": "short"})
    assert wrong.status_code == weak.status_code == 400
    assert (await other.get("/api/v1/accounts")).status_code == 200

    assert (await private.post("/api/v1/auth/password", json=change)).status_code == 200
    assert (await private.get("/api/v1/accounts")).status_code == 200
    assert (await other.get("/api/v1/accounts")).status_code == 401
    assert (await sign_in(other)).status_code == 401
    assert (await sign_in(other, password=change["new_password"])).status_code == 200
    await other.aclose()


@pytest.mark.parametrize(
    "headers",
    [
        {"Sec-Fetch-Site": "cross-site"},
        {"Sec-Fetch-Site": "same-site"},
        {"Sec-Fetch-Site": "", "Origin": "https://evil.example"},
        {"Sec-Fetch-Site": "", "Origin": "null"},
        {"Sec-Fetch-Site": ""},
    ],
)
async def test_another_site_cannot_change_anything(private, headers):
    await sign_in(private)
    reply = await private.post("/api/v1/accounts", json={"name": "x"}, headers=headers)
    assert reply.status_code == 403
    assert (await private.get("/api/v1/accounts")).json()["data"] == []


async def test_an_older_browser_is_checked_by_origin(private):
    await sign_in(private)
    headers = {"Sec-Fetch-Site": "", "Origin": "https://testserver"}
    reply = await private.post("/api/v1/accounts", json={"name": "Mine"}, headers=headers)
    assert reply.status_code == 201


async def test_a_large_sign_in_is_refused_before_it_is_read(private):
    assert (await sign_in(private, password="x" * 20_000)).status_code == 413


async def test_there_is_no_login_in_local_mode(client):
    assert (await client.post("/api/v1/auth/login", json=LOGIN)).status_code == 404
    state = (await client.get("/api/v1/auth/session")).json()["data"]
    assert (state["mode"], state["signed_in"]) == ("local", True)


@pytest.mark.parametrize(
    ("address", "key"),
    [
        ("203.0.113.9", "203.0.113.9"),
        ("2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"),
        ("::ffff:203.0.113.9", "203.0.113.9"),
        ("", "unknown"),
        ("nonsense", "unknown"),
        (None, "unknown"),
    ],
)
def test_address_key(address, key):
    assert address_key(address) == key


async def test_parallel_tries_cannot_slip_past_the_limit(tmp_path, monkeypatch):
    engine = database.create_async_engine(f"sqlite+aiosqlite:///{tmp_path}/race.db")
    database.event.listen(engine.sync_engine, "connect", database.set_sqlite_pragmas)
    async with engine.begin() as conn:
        await conn.run_sync(database.Base.metadata.create_all)
    sessions = database.async_sessionmaker(engine, expire_on_commit=False)
    checked = 0

    async def count_checks(password, stored):
        nonlocal checked
        checked += 1
        await asyncio.sleep(0.01)
        return False

    monkeypatch.setattr("app.services.login_service.check_password", count_checks)

    async def guess():
        async with sessions() as db:
            await LoginService.sign_in(db, "test.trader", "guess", "203.0.113.9")

    await asyncio.gather(*(guess() for _ in range(30)), return_exceptions=True)
    await engine.dispose()
    assert 0 < checked <= 5


async def test_strangers_on_many_addresses_cannot_lock_the_owner_out(private, db_session):
    now = datetime.now(UTC)
    for n in range(101):
        db_session.add(LoginAttempt(id=f"stranger-{n}", address=f"203.0.113.{n}", attempted_at=now))
    await db_session.commit()

    assert (await sign_in(private, password="wrong")).status_code == 429
    assert (await sign_in(private)).status_code == 200
