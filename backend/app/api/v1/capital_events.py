from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.common import APIResponse
from app.services.capital_event_service import CapitalEventService

router = APIRouter(prefix="/capital-events", tags=["Capital Events"])


@router.delete("/{event_id}", response_model=APIResponse[dict])
async def delete_capital_event(
    event_id: str,
    account_id: str,
    db: AsyncSession = Depends(get_db),
):
    await CapitalEventService.delete_capital_event(db, event_id, account_id=account_id)
    return APIResponse(
        success=True,
        data={"deleted": True, "event_id": event_id},
    )
