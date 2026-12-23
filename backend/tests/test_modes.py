"""Unsafe setups must not start, and the demo must not change or leak anything."""

import json
import os
import subprocess
import sys
from datetime import date
from pathlib import Path

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.demo import build_demo

POSTGRES = "postgresql://user:pass@db.example/journal?sslmode=require&channel_binding=require"
BACKEND = Path(__file__).resolve().parents[1]


def settings(**values) -> Settings:
    return Settings(_env_file=None, **values)


@pytest.mark.parametrize(
    "values",
    [
        {"VERCEL": "1"},
        {"VERCEL": "1", "APP_MODE": "local", "DATABASE_URL": POSTGRES},
        {"VERCEL": "1", "APP_MODE": "private"},
        {"VERCEL": "1", "APP_MODE": "demo", "DATABASE_URL": POSTGRES},
        {"APP_MODE": "public"},
    ],
)
def test_unsafe_setups_do_not_start(values):
    with pytest.raises(ValidationError):
        settings(**values)


def test_online_settings():
    online = settings(VERCEL="1", APP_MODE="private", DATABASE_URL=POSTGRES, DEBUG=True)
    assert online.DATABASE_URL == "postgresql+asyncpg://user:pass@db.example/journal"
    assert online.DEBUG is False
    assert online.MAX_UPLOAD_SIZE_BYTES == 4 * 1024 * 1024
    assert settings().APP_MODE == "local"


DEMO_VISIT = """
import json
from fastapi.testclient import TestClient
from sqlalchemy import text
from app.core.config import get_settings
from app.core.database import DEMO_FILE, engine
from app.main import app

out = {"real_file": get_settings().DATABASE_URL in str(engine.url)}
with TestClient(app) as c:
    book = c.get("/api/v1/accounts").json()["data"]
    out["books"] = [b["name"] for b in book]
    q = {"account_id": book[0]["id"]}
    out["summary"] = c.get("/api/v1/analytics/summary", params=q).json()["data"]["total_trades"]
    out["export"] = c.get("/api/v1/trades/export", params=q).status_code
    out["writes"] = sorted({
        c.request(m, r.path.replace("{", "").replace("}", "")).status_code
        for r in app.routes for m in getattr(r, "methods", ()) if m not in ("GET", "HEAD")
    })
    out["docs"] = [c.get(p).status_code for p in ("/docs", "/redoc", "/api/v1/openapi.json")]
    out["mode"] = c.get("/api/v1/auth/session").json()["data"]["mode"]
import asyncio
async def write():
    async with engine.begin() as conn:
        await conn.execute(text("DELETE FROM trades"))
try:
    asyncio.run(write()); out["database"] = "changed"
except Exception as error:
    out["database"] = str(error.orig)
print("RESULT" + json.dumps(out))
"""


def test_the_demo_is_read_only_and_uses_its_own_data(tmp_path):
    """Run as its own process, because the mode is read when the app is imported."""
    env = {**os.environ, "APP_MODE": "demo", "PYTHONPATH": str(BACKEND)}
    run = subprocess.run(
        [sys.executable, "-c", DEMO_VISIT],
        cwd=tmp_path, env=env, capture_output=True, text=True, timeout=60,
    )
    assert run.returncode == 0, run.stderr
    out = json.loads(run.stdout.split("RESULT")[1])
    assert out["books"] == ["Demo book"]
    assert out["summary"] > 60
    assert out["export"] == 200
    assert out["writes"] == [403]
    assert out["docs"] == [404, 404, 404]
    assert out["mode"] == "demo"
    assert "readonly" in out["database"]
    assert not out["real_file"]
    assert list(tmp_path.iterdir()) == []


def test_every_copy_of_the_demo_is_the_same(tmp_path):
    import sqlite3

    rows = []
    for name in ("a.db", "b.db"):
        build_demo(tmp_path / name, date(2026, 12, 23))
        with sqlite3.connect(tmp_path / name) as db:
            rows.append(db.execute("SELECT id, close_time, net_pnl FROM trades ORDER BY id").fetchall())
    assert rows[0] == rows[1]
    assert max(row[1] for row in rows[0]) < "2026-12-23"
