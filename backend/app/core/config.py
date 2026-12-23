from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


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


@lru_cache
def get_settings() -> Settings:
    return Settings()
