import csv
import io
import uuid
from datetime import UTC, datetime

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import NotFoundException, ValidationException
from app.core.trade_integrity import (
    EXIT_RESULTS,
    normalize_strategy,
)
from app.models.account import Account
from app.models.annotation import TradeAnnotation
from app.models.tag import Tag
from app.models.trade import Trade
from app.schemas.trade import (
    ManualTradeCreate,
    TradeAnnotationUpdate,
    TradeFilterParams,
    TradeUpdate,
)

# Explicit whitelist: never expose arbitrary model attributes through dynamic
# attribute access on user-supplied sort fields.
ALLOWED_SORT_FIELDS = frozenset(
    {
        "close_time",
        "net_pnl",
        "symbol",
        "ticket",
        "trade_type",
        "quantity",
        "duration_seconds",
        "result",
        "created_at",
    }
)

# Spreadsheet formula trigger characters (CSV injection defense).
_CSV_FORMULA_PREFIXES = ("=", "+", "-", "@")


def _sanitize_csv_cell(value: object) -> object:
    """Neutralize spreadsheet formula execution for exported text cells.

    Only the serialized representation is changed (a leading apostrophe is
    prefixed); stored database values are never modified. Numeric columns
    pass through untouched, so ordinary negative numbers are not affected.
    """
    if isinstance(value, str) and value.startswith(_CSV_FORMULA_PREFIXES):
        return f"'{value}"
    return value


class TradeService:
    @staticmethod
    async def create_manual_trade(db: AsyncSession, data: ManualTradeCreate) -> Trade:
        account = await db.get(Account, data.account_id)
        if not account:
            raise NotFoundException(f"Account with ID '{data.account_id}' was not found")

        if data.date is not None:
            close_time = (
                data.date.replace(tzinfo=UTC)
                if data.date.tzinfo is None
                else data.date.astimezone(UTC)
            )
        else:
            close_time = datetime.now(UTC)

        timestamp_str = int(close_time.timestamp())
        short_id = uuid.uuid4().hex[:6].upper()
        ticket = f"MANUAL-{timestamp_str}-{short_id}"

        is_eligible = data.is_eligible_six_field_create()

        trade = Trade(
            account_id=data.account_id,
            ticket=ticket,
            source="MANUAL",
            result=data.result,
            strategy=data.strategy,
            is_progress_eligible=is_eligible,
            is_demo=bool(data.is_demo),
            symbol=data.symbol.upper() if data.symbol and data.symbol.strip() else None,
            trade_type=data.trade_type,
            quantity=data.quantity,
            close_time=close_time,
            net_pnl=data.net_pnl,
            gross_pnl=None,
            # Broker execution fields remain strictly NULL
            open_price=None,
            close_price=None,
            duration_seconds=None,
            open_time=None,
            stop_loss=None,
            take_profit=None,
            commission=None,
            taxes=None,
            swap=None,
            pnl_percentage=None,
            pips=None,
        )
        db.add(trade)
        await db.flush()

        if data.logic and data.logic.strip():
            annotation = TradeAnnotation(trade_id=trade.id, notes=data.logic.strip())
            db.add(annotation)

        await db.commit()
        return await TradeService.get_trade(db, trade.id)

    @staticmethod
    async def get_trades(db: AsyncSession, params: TradeFilterParams) -> tuple[list[Trade], int]:
        query = select(Trade).where(Trade.account_id == params.account_id)

        # Filters
        if params.start_date:
            query = query.where(Trade.close_time >= params.start_date)
        if params.end_date:
            query = query.where(Trade.close_time <= params.end_date)
        if params.symbol:
            query = query.where(Trade.symbol == params.symbol.upper())
        if params.trade_type:
            query = query.where(Trade.trade_type == params.trade_type.upper())
        if params.outcome:
            outcome = params.outcome.upper()
            if outcome == "WIN":
                query = query.where(Trade.net_pnl > 0)
            elif outcome == "LOSS":
                query = query.where(Trade.net_pnl < 0)
            elif outcome == "BREAKEVEN":
                query = query.where(Trade.net_pnl == 0)

        if params.tag_id:
            query = query.join(Trade.tags).where(Tag.id == params.tag_id)

        if params.search:
            pattern = f"%{params.search}%"
            query = query.where((Trade.ticket.ilike(pattern)) | (Trade.symbol.ilike(pattern)))

        # Count total matching
        count_query = select(func.count()).select_from(query.subquery())
        total_res = await db.execute(count_query)
        total_count = total_res.scalar_one()

        # Sorting (whitelisted; invalid values are a client error, not a fallback)
        if params.sort_by not in ALLOWED_SORT_FIELDS:
            raise ValidationException(
                f"Invalid sort_by '{params.sort_by}'. Allowed values: {sorted(ALLOWED_SORT_FIELDS)}"
            )
        sort_col = getattr(Trade, params.sort_by)
        if params.sort_order.lower() == "asc":
            query = query.order_by(sort_col.asc())
        else:
            query = query.order_by(sort_col.desc())

        # Pagination
        offset = (params.page - 1) * params.page_size
        query = (
            query.offset(offset)
            .limit(params.page_size)
            .options(selectinload(Trade.tags), selectinload(Trade.annotation))
        )

        result = await db.execute(query)
        trades = list(result.scalars().all())

        return trades, total_count

    @staticmethod
    async def get_trade(
        db: AsyncSession, trade_id: str, account_id: str | None = None
    ) -> Trade:
        query = (
            select(Trade)
            .where(Trade.id == trade_id)
            .options(selectinload(Trade.tags), selectinload(Trade.annotation))
        )
        if account_id is not None:
            query = query.where(Trade.account_id == account_id)
        result = await db.execute(query)
        trade = result.scalar_one_or_none()
        if not trade:
            raise NotFoundException(f"Trade with ID '{trade_id}' was not found")
        return trade

    @staticmethod
    async def get_owned_trade(db: AsyncSession, trade_id: str, account_id: str) -> Trade:
        """Fetch a trade strictly scoped to the supplied account (mutation path).

        A missing OR cross-account trade yields the same 404, so resource
        existence is never leaked across accounts.
        """
        query = (
            select(Trade)
            .where(Trade.id == trade_id, Trade.account_id == account_id)
            .options(selectinload(Trade.tags), selectinload(Trade.annotation))
        )
        result = await db.execute(query)
        trade = result.scalar_one_or_none()
        if not trade:
            raise NotFoundException(f"Trade with ID '{trade_id}' was not found")
        return trade

    @staticmethod
    async def update_trade(
        db: AsyncSession,
        trade_id: str,
        data: TradeUpdate,
        account_id: str,
    ) -> Trade:
        trade = await TradeService.get_owned_trade(db, trade_id, account_id)

        if trade.source != "MANUAL":
            raise ValidationException(
                "Only manual trades can be edited. Imported trades are immutable."
            )

        # Explicit PATCH semantics: a field absent from the payload is never
        # modified; a field explicitly present (including null/empty) is applied.
        provided = data.model_fields_set

        if "close_time" in provided and data.close_time is not None:
            trade.close_time = (
                data.close_time.replace(tzinfo=UTC)
                if data.close_time.tzinfo is None
                else data.close_time.astimezone(UTC)
            )
        elif "date" in provided and data.date is not None:
            trade.close_time = (
                data.date.replace(tzinfo=UTC)
                if data.date.tzinfo is None
                else data.date.astimezone(UTC)
            )
        if "result" in provided and data.result is not None:
            if trade.is_progress_eligible and data.result not in EXIT_RESULTS:
                raise ValidationException(
                    "result must be one of TP, SL, TRAILING_SL, MANUAL_CLOSE"
                )
            trade.result = data.result
        if "net_pnl" in provided and data.net_pnl is not None:
            trade.net_pnl = data.net_pnl
        if "symbol" in provided:
            cleaned_symbol = (
                data.symbol.strip().upper() if data.symbol and data.symbol.strip() else None
            )
            if trade.is_progress_eligible and cleaned_symbol is None:
                raise ValidationException("Symbol is required for manual trades.")
            trade.symbol = cleaned_symbol
        if "trade_type" in provided:
            if trade.is_progress_eligible and data.trade_type is None:
                raise ValidationException("Trade type is required for manual trades.")
            trade.trade_type = data.trade_type
        if "quantity" in provided:
            if trade.is_progress_eligible and data.quantity is None:
                raise ValidationException("Quantity is required for manual trades.")
            trade.quantity = data.quantity
        if "strategy" in provided:
            if trade.is_progress_eligible and data.strategy is None:
                raise ValidationException("Strategy is required for manual trades.")
            trade.strategy = data.strategy
        if "is_demo" in provided and data.is_demo is not None:
            trade.is_demo = data.is_demo
            if data.is_demo:
                trade.is_progress_eligible = False

        trade.updated_at = datetime.now(UTC)
        await db.commit()
        await db.refresh(trade)
        return await TradeService.get_trade(db, trade.id, account_id=account_id)

    @staticmethod
    async def delete_trade(
        db: AsyncSession, trade_id: str, account_id: str
    ) -> bool:
        trade = await TradeService.get_owned_trade(db, trade_id, account_id)

        await db.delete(trade)
        await db.commit()
        return True

    @staticmethod
    async def update_trade_annotation(
        db: AsyncSession,
        trade_id: str,
        data: TradeAnnotationUpdate,
        account_id: str,
    ) -> Trade:
        trade = await TradeService.get_owned_trade(db, trade_id, account_id)

        # Explicit PATCH semantics via model_fields_set:
        #   field absent        -> keep current value
        #   field present ""    -> clear (NULL)
        #   field present null  -> clear (NULL)
        #   field present value -> set value
        provided = data.model_fields_set

        current = trade.annotation
        resolved_notes = (
            (data.notes.strip() if data.notes and data.notes.strip() else None)
            if "notes" in provided
            else (current.notes if current else None)
        )
        resolved_mistake_category = (
            (data.mistake_category.strip() if data.mistake_category and data.mistake_category.strip() else None)
            if "mistake_category" in provided
            else (current.mistake_category if current else None)
        )
        resolved_rating = (
            data.rating if "rating" in provided else (current.rating if current else None)
        )

        if current is None:
            # Avoid fabricating an all-NULL annotation row when nothing is set.
            if resolved_notes is None and resolved_mistake_category is None and resolved_rating is None:
                current = None
            else:
                current = TradeAnnotation(trade_id=trade.id)
                db.add(current)

        if current is not None:
            current.notes = resolved_notes
            current.mistake_category = resolved_mistake_category
            current.rating = resolved_rating

        # Update tags if provided
        if data.tag_ids is not None:
            tags_res = await db.execute(
                select(Tag).where(Tag.id.in_(data.tag_ids), Tag.account_id == trade.account_id)
            )
            trade.tags = list(tags_res.scalars().all())

        await db.commit()
        await db.refresh(trade)
        return trade

    @staticmethod
    async def export_trades_csv(db: AsyncSession, params: TradeFilterParams) -> str:
        # Fetch all matching trades without pagination limit
        query = select(Trade).where(Trade.account_id == params.account_id)
        if params.start_date:
            query = query.where(Trade.close_time >= params.start_date)
        if params.end_date:
            query = query.where(Trade.close_time <= params.end_date)
        if params.symbol:
            query = query.where(Trade.symbol == params.symbol.upper())
        if params.trade_type:
            query = query.where(Trade.trade_type == params.trade_type.upper())
        if params.outcome:
            outcome = params.outcome.upper()
            if outcome == "WIN":
                query = query.where(Trade.net_pnl > 0)
            elif outcome == "LOSS":
                query = query.where(Trade.net_pnl < 0)
            elif outcome == "BREAKEVEN":
                query = query.where(Trade.net_pnl == 0)

        query = query.order_by(Trade.close_time.asc())
        result = await db.execute(query)
        trades = result.scalars().all()

        output = io.StringIO()
        writer = csv.writer(output)
        writer.writerow(
            [
                "Ticket",
                "Symbol",
                "Type",
                "Size",
                "Open Time",
                "Open Price",
                "S / L",
                "T / P",
                "Close Time",
                "Close Price",
                "Duration (s)",
                "Commission",
                "Taxes",
                "Swap",
                "Gross PnL",
                "Net PnL",
            ]
        )

        for t in trades:
            writer.writerow(
                [
                    _sanitize_csv_cell(t.ticket),
                    _sanitize_csv_cell(t.symbol or ""),
                    t.trade_type or "",
                    t.quantity if t.quantity is not None else "",
                    t.open_time.isoformat() if t.open_time else "",
                    t.open_price if t.open_price is not None else "",
                    t.stop_loss if t.stop_loss is not None else "",
                    t.take_profit if t.take_profit is not None else "",
                    t.close_time.isoformat() if t.close_time else "",
                    t.close_price if t.close_price is not None else "",
                    t.duration_seconds if t.duration_seconds is not None else "",
                    t.commission if t.commission is not None else "",
                    t.taxes if t.taxes is not None else "",
                    t.swap if t.swap is not None else "",
                    t.gross_pnl if t.gross_pnl is not None else "",
                    t.net_pnl,
                ]
            )

        return output.getvalue()

