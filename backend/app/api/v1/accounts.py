from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.account import AccountCreate, AccountResponse, AccountUpdate
from app.schemas.capital_event import CapitalEventCreate, CapitalEventResponse
from app.schemas.common import APIResponse
from app.services.account_service import AccountService
from app.services.capital_event_service import CapitalEventService

router = APIRouter(prefix="/accounts", tags=["Accounts"])


@router.get("", response_model=APIResponse[list[AccountResponse]])
async def list_accounts(
    include_inactive: bool = False,
    db: AsyncSession = Depends(get_db),
):
    accounts = await AccountService.get_all_accounts(db, include_inactive)
    return APIResponse(
        success=True,
        data=[AccountResponse.model_validate(acc) for acc in accounts],
    )


@router.post("", response_model=APIResponse[AccountResponse], status_code=status.HTTP_201_CREATED)
async def create_account(
    data: AccountCreate,
    db: AsyncSession = Depends(get_db),
):
    account = await AccountService.create_account(db, data)
    return APIResponse(
        success=True,
        data=AccountResponse.model_validate(account),
    )


@router.get("/{account_id}", response_model=APIResponse[AccountResponse])
async def get_account(
    account_id: str,
    db: AsyncSession = Depends(get_db),
):
    account = await AccountService.get_account(db, account_id)
    return APIResponse(
        success=True,
        data=AccountResponse.model_validate(account),
    )


@router.patch("/{account_id}", response_model=APIResponse[AccountResponse])
async def update_account(
    account_id: str,
    data: AccountUpdate,
    db: AsyncSession = Depends(get_db),
):
    account = await AccountService.update_account(db, account_id, data)
    return APIResponse(
        success=True,
        data=AccountResponse.model_validate(account),
    )


@router.delete("/{account_id}", response_model=APIResponse[dict])
async def delete_account(
    account_id: str,
    db: AsyncSession = Depends(get_db),
):
    await AccountService.delete_account(db, account_id)
    return APIResponse(
        success=True,
        data={"deleted": True, "account_id": account_id},
    )


# Capital Events endpoints
@router.get("/{account_id}/capital-events", response_model=APIResponse[list[CapitalEventResponse]])
async def list_capital_events(
    account_id: str,
    db: AsyncSession = Depends(get_db),
):
    events = await CapitalEventService.get_capital_events(db, account_id)
    return APIResponse(
        success=True,
        data=[CapitalEventResponse.model_validate(e) for e in events],
    )


@router.post(
    "/{account_id}/capital-events",
    response_model=APIResponse[CapitalEventResponse],
    status_code=status.HTTP_201_CREATED,
)
async def create_capital_event(
    account_id: str,
    data: CapitalEventCreate,
    db: AsyncSession = Depends(get_db),
):
    event = await CapitalEventService.create_capital_event(db, account_id, data)
    return APIResponse(
        success=True,
        data=CapitalEventResponse.model_validate(event),
    )


@router.delete("/{account_id}/capital-events/{event_id}", response_model=APIResponse[dict])
async def delete_capital_event_nested(
    account_id: str,
    event_id: str,
    db: AsyncSession = Depends(get_db),
):
    await CapitalEventService.delete_capital_event(db, event_id, account_id=account_id)
    return APIResponse(
        success=True,
        data={"deleted": True, "event_id": event_id},
    )

