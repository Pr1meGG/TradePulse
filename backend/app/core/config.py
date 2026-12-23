from functools import lru_cache
from typing import Literal, Self

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url

THIS_COMPUTER = {None, "", "localhost", "127.0.0.1", "::1"}
VERCEL_UPLOAD_LIMIT = 4 * 1024 * 1024  # Vercel itself refuses a request over 4.5 MB.


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Environment
    ENVIRONMENT: str = Field(
        default="development", description="development, test, staging, production"
    )
    DEBUG: bool = Field(default=True)
    LOG_LEVEL: str = Field(default="INFO")
    # local: this computer, no login. private: login required. demo: read only, made-up trades.
    APP_MODE: Literal["local", "private", "demo"] | None = None
    VERCEL: bool = False  # Vercel sets this itself.

    # API Server
    API_V1_STR: str = "/api/v1"
    PROJECT_NAME: str = "TradePulse API"
    HOST: str = "0.0.0.0"
    PORT: int = 8000

    # Security & CORS
    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://localhost:3000",
        "http://127.0.0.1:5173",
        "http://127.0.0.1:3000",
    ]
    MAX_UPLOAD_SIZE_BYTES: int = 15 * 1024 * 1024  # 15 MB

    # Database
    # Default to local SQLite with async driver for dev; override via DATABASE_URL for Postgres
    DATABASE_URL: str = Field(
        default="sqlite+aiosqlite:///./tradepulse.db",
        description="Async database connection string",
    )
    # Sync database URL for Alembic migrations
    SYNC_DATABASE_URL: str = Field(
        default="sqlite:///./tradepulse.db",
        description="Sync database connection string for migrations",
    )
    DB_ECHO: bool = False
    BACKUP_KEEP: int = Field(
        default=14, ge=1, description="Daily SQLite copies to keep, in a backups folder beside it"
    )

    @field_validator("DATABASE_URL")
    @classmethod
    def use_async_driver(cls, value: str) -> str:
        """Accept the address as a Postgres host gives it. The app sets TLS itself."""
        url = make_url(value)
        if url.get_backend_name() not in {"postgres", "postgresql"}:
            return value
        return (
            url.set(drivername="postgresql+asyncpg")
            .difference_update_query(["sslmode", "channel_binding"])
            .render_as_string(hide_password=False)
        )

    @property
    def is_postgres(self) -> bool:
        return self.DATABASE_URL.startswith("postgresql")

    @model_validator(mode="after")
    def refuse_unsafe_setups(self) -> Self:
        if self.APP_MODE is None:
            if self.VERCEL:
                raise ValueError("Set APP_MODE to private or demo")
            self.APP_MODE = "local"
        if self.VERCEL and self.APP_MODE == "local":
            raise ValueError("APP_MODE=local has no login, so it cannot run on Vercel")
        if self.APP_MODE == "local" and self.is_postgres:
            if make_url(self.DATABASE_URL).host not in THIS_COMPUTER:
                raise ValueError("APP_MODE=local has no login. Use private with a hosted database")
        if self.VERCEL and self.APP_MODE == "private" and not self.is_postgres:
            raise ValueError("APP_MODE=private on Vercel needs a Postgres DATABASE_URL")
        if self.APP_MODE == "demo" and self.is_postgres:
            raise ValueError("The demo makes its own data. Remove DATABASE_URL from it")
        if self.APP_MODE != "local":
            self.DEBUG = False
        if self.VERCEL:
            self.MAX_UPLOAD_SIZE_BYTES = min(self.MAX_UPLOAD_SIZE_BYTES, VERCEL_UPLOAD_LIMIT)
        return self


@lru_cache
def get_settings() -> Settings:
    return Settings()
