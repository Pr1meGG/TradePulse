from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.analytics import (
    BreakdownItem,
    CalendarDayStats,
    DistributionBin,
    EquityPoint,
    HabitReport,
    KPIHUDResponse,
)
from app.schemas.common import APIResponse
from app.schemas.trade import TradeFilterParams
from app.services.analytics_service import AnalyticsService

router = APIRouter(prefix="/analytics", tags=["Analytics"])


def trade_filters(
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
) -> TradeFilterParams:
    """The filters every figure accepts. They match GET /trades."""
    return TradeFilterParams(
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
    )


Filters = Annotated[TradeFilterParams, Depends(trade_filters)]
Database = Annotated[AsyncSession, Depends(get_db)]


@router.get("/summary", response_model=APIResponse[KPIHUDResponse])
async def get_kpi_summary(params: Filters, db: Database):
    return APIResponse(success=True, data=await AnalyticsService.get_kpis(db, params))


@router.get("/equity-curve", response_model=APIResponse[list[EquityPoint]])
async def get_equity_curve(params: Filters, db: Database):
    return APIResponse(success=True, data=await AnalyticsService.get_equity_curve(db, params))


@router.get("/calendar", response_model=APIResponse[list[CalendarDayStats]])
async def get_calendar(
    params: Filters,
    db: Database,
    year: int | None = Query(default=None),
    month: int | None = Query(default=None, ge=1, le=12),
):
    stats = await AnalyticsService.get_calendar(db, params, year=year, month=month)
    return APIResponse(success=True, data=stats)


@router.get("/breakdowns", response_model=APIResponse[list[BreakdownItem]])
async def get_breakdowns(
    params: Filters,
    db: Database,
    dimension: str = Query(
        default="symbol",
        description="symbol, direction, day_of_week, session, duration, result, strategy",
    ),
):
    breakdowns = await AnalyticsService.get_breakdowns(db, params, dimension=dimension)
    return APIResponse(success=True, data=breakdowns)


@router.get("/habits", response_model=APIResponse[HabitReport])
async def get_habits(params: Filters, db: Database):
    return APIResponse(success=True, data=await AnalyticsService.get_habits(db, params))


@router.get("/distribution", response_model=APIResponse[list[DistributionBin]])
async def get_distribution(
    params: Filters,
    db: Database,
    num_bins: int = Query(default=20, ge=5, le=50),
):
    bins = await AnalyticsService.get_distribution(db, params, num_bins=num_bins)
    return APIResponse(success=True, data=bins)
