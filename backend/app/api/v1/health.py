from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.common import APIResponse

router = APIRouter(tags=["Health"])


@router.get("/health", response_model=APIResponse[dict])
async def health_check(db: AsyncSession = Depends(get_db)):
    """Health & Readiness probe checking database connectivity."""
    try:
        await db.execute(text("SELECT 1"))
        db_status = "healthy"
    except Exception as e:
        db_status = f"unhealthy: {str(e)}"

    return APIResponse(
        success=True,
        data={
            "status": "online",
            "service": "TradePulse API",
            "version": "0.1.0",
            "database": db_status,
        },
    )
