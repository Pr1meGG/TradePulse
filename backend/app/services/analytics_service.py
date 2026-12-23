from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.analytics.engine import AnalyticsEngine
from app.analytics.habits import build_habit_report
from app.core.exceptions import NotFoundException
from app.core.trade_integrity import dedupe_strategies
from app.models.account import Account
from app.models.capital_event import CapitalEvent
from app.models.tag import Tag
from app.models.trade import Trade
from app.schemas.analytics import (
    BreakdownItem,
    CalendarDayStats,
    DistributionBin,
    EquityPoint,
    HabitReport,
    KPIHUDResponse,
)
from app.schemas.trade import TradeFilterParams
from app.services.trade_service import TradeService


async def _book_trades(
    db: AsyncSession, params: TradeFilterParams, *options
) -> tuple[Account, list[Trade]]:
    """The book and its matching trades in closing order. The ledger's own filter picks them."""
    account = await db.get(Account, params.account_id)
    if not account:
        raise NotFoundException(f"Account with ID '{params.account_id}' was not found")
    trades = await db.execute(
        TradeService.build_filtered_query(params)
        .options(*options)
        .order_by(Trade.close_time.asc(), Trade.id.asc())
    )
    return account, list(trades.scalars())


class AnalyticsService:
    @staticmethod
    async def get_kpis(db: AsyncSession, params: TradeFilterParams) -> KPIHUDResponse:
        account, trades = await _book_trades(db, params)

        # Load capital events for account
        cap_res = await db.execute(
            select(CapitalEvent).where(CapitalEvent.account_id == params.account_id)
        )
        capital_events = list(cap_res.scalars().all())
        total_deposits = sum(
            float(e.amount) for e in capital_events if e.event_type == "DEPOSIT"
        )
        total_withdrawals = sum(
            float(e.amount) for e in capital_events if e.event_type == "WITHDRAWAL"
        )
        total_capital_added = round(total_deposits - total_withdrawals, 2)

        # Account-scoped progress count & distinct saved strategies (demo excluded)
        manual_count_res = await db.execute(
            select(func.count(Trade.id)).where(
                Trade.account_id == params.account_id,
                Trade.source == "MANUAL",
                Trade.is_progress_eligible.is_(True),
                Trade.is_demo.is_(False),
            )
        )
        manual_trade_count = int(manual_count_res.scalar_one() or 0)

        strategies_res = await db.execute(
            select(Trade.strategy).where(
                Trade.account_id == params.account_id,
                Trade.strategy.is_not(None),
                Trade.is_demo.is_(False),
            )
        )
        strategies = dedupe_strategies(["radar", *strategies_res.scalars().all()])

        return AnalyticsEngine.compute_kpis(
            trades=trades,
            starting_balance=float(account.initial_balance)
            if account.initial_balance is not None
            else None,
            total_capital_added=total_capital_added,
            total_deposits=total_deposits,
            total_withdrawals=total_withdrawals,
            manual_trade_count=manual_trade_count,
            strategies=strategies,
        )

    @staticmethod
    async def get_equity_curve(db: AsyncSession, params: TradeFilterParams) -> list[EquityPoint]:
        account, trades = await _book_trades(db, params)
        return AnalyticsEngine.compute_equity_curve(
            trades=trades,
            starting_balance=float(account.initial_balance)
            if account.initial_balance is not None
            else None,
        )

    @staticmethod
    async def get_calendar(
        db: AsyncSession,
        params: TradeFilterParams,
        year: int | None = None,
        month: int | None = None,
    ) -> list[CalendarDayStats]:
        account, trades = await _book_trades(db, params)
        return AnalyticsEngine.compute_calendar(
            trades=trades,
            year=year,
            month=month,
            account_tz=account.source_timezone,
        )

    @staticmethod
    async def get_breakdowns(
        db: AsyncSession,
        params: TradeFilterParams,
        dimension: str = "symbol",
    ) -> list[BreakdownItem]:
        account, trades = await _book_trades(db, params)
        return AnalyticsEngine.compute_breakdowns(
            trades=trades,
            dimension=dimension,
            account_tz=account.source_timezone,
        )

    @staticmethod
    async def get_habits(db: AsyncSession, params: TradeFilterParams) -> HabitReport:
        _, trades = await _book_trades(
            db, params, selectinload(Trade.tags), selectinload(Trade.annotation)
        )
        habits = await db.execute(
            select(Tag).where(Tag.account_id == params.account_id, Tag.kind == "HABIT")
        )
        return build_habit_report(trades, list(habits.scalars()))

    @staticmethod
    async def get_distribution(
        db: AsyncSession, params: TradeFilterParams, num_bins: int = 20
    ) -> list[DistributionBin]:
        _, trades = await _book_trades(db, params)
        return AnalyticsEngine.compute_distribution(trades, num_bins)
