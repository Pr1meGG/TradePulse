from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.schemas.analytics import (
    BreakdownItem,
    CalendarDayStats,
    DistributionBin,
    EquityPoint,
    KPIHUDResponse,
)
from app.schemas.common import APIResponse
from app.schemas.trade import TradeFilterParams
from app.services.analytics_service import AnalyticsService

router = APIRouter(prefix="/analytics", tags=["Analytics"])


@router.get("/summary", response_model=APIResponse[KPIHUDResponse])
async def get_kpi_summary(
    account_id: str,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    symbol: str | None = None,
    trade_type: str | None = None,
    exclude_demo: bool = False,
    db: AsyncSession = Depends(get_db),
):
    params = TradeFilterParams(
        account_id=account_id,
        start_date=start_date,
        end_date=end_date,
        symbol=symbol,
        trade_type=trade_type,
        exclude_demo=exclude_demo,
    )
    kpis = await AnalyticsService.get_kpis(db, params)
    return APIResponse(success=True, data=kpis)


@router.get("/equity-curve", response_model=APIResponse[list[EquityPoint]])
async def get_equity_curve(
    account_id: str,
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    symbol: str | None = None,
    trade_type: str | None = None,
    exclude_demo: bool = False,
    db: AsyncSession = Depends(get_db),
):
    params = TradeFilterParams(
        account_id=account_id,
        start_date=start_date,
        end_date=end_date,
        symbol=symbol,
        trade_type=trade_type,
        exclude_demo=exclude_demo,
    )
    points = await AnalyticsService.get_equity_curve(db, params)
    return APIResponse(success=True, data=points)


@router.get("/calendar", response_model=APIResponse[list[CalendarDayStats]])
async def get_calendar(
    account_id: str,
    year: int | None = Query(default=None),
    month: int | None = Query(default=None, ge=1, le=12),
    exclude_demo: bool = False,
    db: AsyncSession = Depends(get_db),
):
    stats = await AnalyticsService.get_calendar(
        db=db,
        account_id=account_id,
        year=year,
        month=month,
        exclude_demo=exclude_demo,
    )
    return APIResponse(success=True, data=stats)


@router.get("/breakdowns", response_model=APIResponse[list[BreakdownItem]])
async def get_breakdowns(
    account_id: str,
    dimension: str = Query(
        default="symbol",
        description="symbol, direction, day_of_week, session, duration, result, strategy",
    ),
    start_date: datetime | None = None,
    end_date: datetime | None = None,
    exclude_demo: bool = False,
    db: AsyncSession = Depends(get_db),
):
    params = TradeFilterParams(
        account_id=account_id,
        start_date=start_date,
        end_date=end_date,
        exclude_demo=exclude_demo,
    )
    breakdowns = await AnalyticsService.get_breakdowns(
        db=db,
        params=params,
        dimension=dimension,
    )
    return APIResponse(success=True, data=breakdowns)


@router.get("/distribution", response_model=APIResponse[list[DistributionBin]])
async def get_distribution(
    account_id: str,
    num_bins: int = Query(default=20, ge=5, le=50),
    exclude_demo: bool = False,
    db: AsyncSession = Depends(get_db),
):
    bins = await AnalyticsService.get_distribution(
        db=db,
        account_id=account_id,
        num_bins=num_bins,
        exclude_demo=exclude_demo,
    )
    return APIResponse(success=True, data=bins)
