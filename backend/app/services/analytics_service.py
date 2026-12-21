from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.analytics.engine import AnalyticsEngine
from app.core.exceptions import NotFoundException
from app.core.trade_integrity import dedupe_strategies, not_legacy_placeholder_filter
from app.models.account import Account
from app.models.capital_event import CapitalEvent
from app.models.trade import Trade
from app.schemas.analytics import (
    BreakdownItem,
    CalendarDayStats,
    DistributionBin,
    EquityPoint,
    KPIHUDResponse,
)
from app.schemas.trade import TradeFilterParams


class AnalyticsService:
    @staticmethod
    async def get_kpis(db: AsyncSession, params: TradeFilterParams) -> KPIHUDResponse:
        # Load account for starting balance
        acc_res = await db.execute(select(Account).where(Account.id == params.account_id))
        account = acc_res.scalar_one_or_none()
        if not account:
            raise NotFoundException(f"Account with ID '{params.account_id}' was not found")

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

        # Query matching trades
        query = select(Trade).where(Trade.account_id == params.account_id)
        if params.exclude_demo:
            query = query.where(Trade.is_demo.is_(False))
        if params.start_date:
            query = query.where(Trade.close_time >= params.start_date)
        if params.end_date:
            query = query.where(Trade.close_time <= params.end_date)
        if params.symbol:
            query = query.where(
                Trade.symbol == params.symbol.upper(),
                not_legacy_placeholder_filter(Trade),
            )
        if params.trade_type:
            query = query.where(
                Trade.trade_type == params.trade_type.upper(),
                not_legacy_placeholder_filter(Trade),
            )

        query = query.order_by(Trade.close_time.asc())
        trades_res = await db.execute(query)
        trades = list(trades_res.scalars().all())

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
        acc_res = await db.execute(select(Account).where(Account.id == params.account_id))
        account = acc_res.scalar_one_or_none()
        if not account:
            raise NotFoundException(f"Account with ID '{params.account_id}' was not found")

        query = select(Trade).where(Trade.account_id == params.account_id)
        if params.exclude_demo:
            query = query.where(Trade.is_demo.is_(False))
        if params.start_date:
            query = query.where(Trade.close_time >= params.start_date)
        if params.end_date:
            query = query.where(Trade.close_time <= params.end_date)
        if params.symbol:
            query = query.where(
                Trade.symbol == params.symbol.upper(),
                not_legacy_placeholder_filter(Trade),
            )
        if params.trade_type:
            query = query.where(
                Trade.trade_type == params.trade_type.upper(),
                not_legacy_placeholder_filter(Trade),
            )

        query = query.order_by(Trade.close_time.asc())
        trades_res = await db.execute(query)
        trades = list(trades_res.scalars().all())

        return AnalyticsEngine.compute_equity_curve(
            trades=trades,
            starting_balance=float(account.initial_balance)
            if account.initial_balance is not None
            else None,
        )

    @staticmethod
    async def get_calendar(
        db: AsyncSession,
        account_id: str,
        year: int | None = None,
        month: int | None = None,
        exclude_demo: bool = False,
    ) -> list[CalendarDayStats]:
        acc_res = await db.execute(select(Account).where(Account.id == account_id))
        account = acc_res.scalar_one_or_none()
        if not account:
            raise NotFoundException(f"Account with ID '{account_id}' was not found")

        query = select(Trade).where(Trade.account_id == account_id)
        if exclude_demo:
            query = query.where(Trade.is_demo.is_(False))
        trades_res = await db.execute(query.order_by(Trade.close_time.asc()))
        trades = list(trades_res.scalars().all())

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
        acc_res = await db.execute(select(Account).where(Account.id == params.account_id))
        account = acc_res.scalar_one_or_none()
        if not account:
            raise NotFoundException(f"Account with ID '{params.account_id}' was not found")

        query = select(Trade).where(Trade.account_id == params.account_id)
        if params.exclude_demo:
            query = query.where(Trade.is_demo.is_(False))
        if params.start_date:
            query = query.where(Trade.close_time >= params.start_date)
        if params.end_date:
            query = query.where(Trade.close_time <= params.end_date)

        trades_res = await db.execute(query)
        trades = list(trades_res.scalars().all())

        return AnalyticsEngine.compute_breakdowns(
            trades=trades,
            dimension=dimension,
            account_tz=account.source_timezone,
        )

    @staticmethod
    async def get_distribution(
        db: AsyncSession,
        account_id: str,
        num_bins: int = 20,
        exclude_demo: bool = False,
    ) -> list[DistributionBin]:
        # Unknown accounts 404 like every other analytics endpoint, instead of
        # silently returning an empty distribution.
        acc_res = await db.execute(select(Account).where(Account.id == account_id))
        account = acc_res.scalar_one_or_none()
        if not account:
            raise NotFoundException(f"Account with ID '{account_id}' was not found")

        query = select(Trade).where(Trade.account_id == account_id)
        if exclude_demo:
            query = query.where(Trade.is_demo.is_(False))
        trades_res = await db.execute(query)
        trades = list(trades_res.scalars().all())
        return AnalyticsEngine.compute_distribution(trades, num_bins)
