from datetime import datetime

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.common import APIMeta, APIResponse
from app.schemas.trade import (
    ManualTradeCreate,
    TradeAnnotationUpdate,
    TradeFilterParams,
    TradeResponse,
    TradeUpdate,
)
from app.services.trade_service import TradeService

router = APIRouter(prefix="/trades", tags=["Trades"])


@router.post("/manual", response_model=APIResponse[TradeResponse], status_code=201)
async def create_manual_trade(
    data: ManualTradeCreate,
    db: AsyncSession = Depends(get_db),
):
    trade = await TradeService.create_manual_trade(db, data)
    return APIResponse(
        success=True,
        data=TradeResponse.model_validate(trade),
    )


@router.get("/strategies", response_model=APIResponse[list[str]])
async def list_trade_strategies(
    account_id: str,
    exclude_demo: bool = False,
    db: AsyncSession = Depends(get_db),
):
    strategies = await TradeService.get_account_strategies(
        db,
        account_id=account_id,
        exclude_demo=exclude_demo,
    )
    return APIResponse(
        success=True,
        data=strategies,
    )


@router.get("", response_model=APIResponse[list[TradeResponse]])
async def list_trades(
    account_id: str,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    symbol: str | None = None,
    trade_type: str | None = None,
    result: str | None = None,
    strategy: str | None = None,
    tag_id: str | None = None,
    search: str | None = None,
    exclude_demo: bool = False,
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=500),
    sort_by: str = Query(
        default="close_time",
        pattern="^(close_time|net_pnl|symbol|ticket|trade_type|quantity|duration_seconds|result|created_at)$",
        description="Sortable trade fields",
    ),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    db: AsyncSession = Depends(get_db),
):
    params = TradeFilterParams(
        account_id=account_id,
        start_date=start_date,
        end_date=end_date,
        symbol=symbol,
        trade_type=trade_type,
        result=result,
        strategy=strategy,
        tag_id=tag_id,
        search=search,
        exclude_demo=exclude_demo,
        page=page,
        page_size=page_size,
        sort_by=sort_by,
        sort_order=sort_order,
    )

    trades, total_count = await TradeService.get_trades(db, params)

    return APIResponse(
        success=True,
        data=[TradeResponse.model_validate(t) for t in trades],
        meta=APIMeta(
            total_count=total_count,
            page=page,
            page_size=page_size,
        ),
    )


@router.get("/export")
async def export_trades(
    account_id: str,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    symbol: str | None = None,
    trade_type: str | None = None,
    result: str | None = None,
    strategy: str | None = None,
    tag_id: str | None = None,
    search: str | None = None,
    exclude_demo: bool = False,
    page: int | None = Query(default=None, ge=1),
    page_size: int | None = Query(default=None, ge=1, le=500),
    sort_by: str = Query(
        default="close_time",
        pattern="^(close_time|net_pnl|symbol|ticket|trade_type|quantity|duration_seconds|result|created_at)$",
        description="Sortable trade fields",
    ),
    sort_order: str = Query(default="desc", pattern="^(asc|desc)$"),
    db: AsyncSession = Depends(get_db),
):
    paginate = page is not None or page_size is not None
    params = TradeFilterParams(
        account_id=account_id,
        start_date=start_date,
        end_date=end_date,
        symbol=symbol,
        trade_type=trade_type,
        result=result,
        strategy=strategy,
        tag_id=tag_id,
        search=search,
        exclude_demo=exclude_demo,
        page=page if page is not None else 1,
        page_size=page_size if page_size is not None else 50,
        sort_by=sort_by,
        sort_order=sort_order,
    )
    csv_data = await TradeService.export_trades_csv(db, params, paginate=paginate)
    return Response(
        content=csv_data,
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename=trades_export_{account_id}.csv"},
    )


@router.get("/{trade_id}", response_model=APIResponse[TradeResponse])
async def get_trade(
    trade_id: str,
    account_id: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    trade = await TradeService.get_trade(db, trade_id, account_id=account_id)
    return APIResponse(
        success=True,
        data=TradeResponse.model_validate(trade),
    )


@router.patch("/{trade_id}", response_model=APIResponse[TradeResponse])
async def update_trade(
    trade_id: str,
    data: TradeUpdate,
    account_id: str,
    db: AsyncSession = Depends(get_db),
):
    trade = await TradeService.update_trade(db, trade_id, data, account_id=account_id)
    return APIResponse(
        success=True,
        data=TradeResponse.model_validate(trade),
    )


@router.delete("/{trade_id}", response_model=APIResponse[dict])
async def delete_trade(
    trade_id: str,
    account_id: str,
    db: AsyncSession = Depends(get_db),
):
    await TradeService.delete_trade(db, trade_id, account_id=account_id)
    return APIResponse(
        success=True,
        data={"deleted": True, "trade_id": trade_id},
    )


@router.patch("/{trade_id}/annotations", response_model=APIResponse[TradeResponse])
async def update_trade_annotation(
    trade_id: str,
    data: TradeAnnotationUpdate,
    account_id: str,
    db: AsyncSession = Depends(get_db),
):
    trade = await TradeService.update_trade_annotation(
        db, trade_id, data, account_id=account_id
    )
    return APIResponse(
        success=True,
        data=TradeResponse.model_validate(trade),
    )
