from fastapi import APIRouter, Depends, Response, status
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.logging import get_logger
from app.schemas.common import APIResponse

router = APIRouter(tags=["Health"])
logger = get_logger("app.health")


@router.get("/health", response_model=APIResponse[dict])
async def health_check(response: Response, db: AsyncSession = Depends(get_db)):
    """Health & Readiness probe checking database connectivity."""
    try:
        await db.execute(text("SELECT 1"))
        db_status = "healthy"
    except Exception:
        logger.exception("Health check could not reach the database")
        db_status = "unhealthy"
        response.status_code = status.HTTP_503_SERVICE_UNAVAILABLE

    return APIResponse(
        success=db_status == "healthy",
        data={
            "status": "online" if db_status == "healthy" else "degraded",
            "service": "TradePulse API",
            "version": "0.1.0",
            "database": db_status,
        },
    )
