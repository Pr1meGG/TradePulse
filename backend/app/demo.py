"""The public demo's journal. Every trade, note and amount here is made up in code."""

import random
import uuid
from datetime import UTC, date, datetime, time, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.database import Base
from app.models import Account, CapitalEvent, Tag, Trade, TradeAnnotation

ZONE = ZoneInfo("Asia/Kolkata")
DAYS = 150
SYMBOLS = {"NIFTY": 50, "BANKNIFTY": 15, "RELIANCE": 40, "INFY": 60, "TCS": 25, "XAUUSD": 0.1}
# Name: share of trades, chance of a win.
STRATEGIES = {"Breakout": (4, 0.56), "Pullback": (3, 0.62), "Range": (2, 0.48), "News": (1, 0.35)}
WIN_NOTES = [
    "Waited for the retest and took it at the level.",
    "Clean trend day. Held to target.",
    "Trailed the stop behind each swing low.",
    "Small size, good entry, no stress.",
]
LOSS_NOTES = [
    "Entered before the candle closed.",
    "Chased the move after missing the first entry.",
    "Good setup, it just did not work. Stop was respected.",
    "Took a third trade after two losses. Overtrading again.",
]
PLAN = "Two trades a day at most.\nStop after two losses in a row.\nRisk the same amount on every trade."


def _id(name: str) -> str:
    """The same id every time, because several copies of the demo can run at once."""
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"tradepulse-demo/{name}"))


def build_demo(path: Path, today: date | None = None) -> None:
    pick = random.Random(11)
    today = today or datetime.now(ZONE).date()
    account_id = _id("book")
    start = today - timedelta(days=DAYS)

    def tag(name: str, color: str, kind: str = "LABEL", words: str | None = None) -> Tag:
        return Tag(
            id=_id(f"tag-{name}"), account_id=account_id, name=name, color=color, kind=kind, words=words
        )

    a_plus = tag("A+ setup", "#34C759")
    overtrade = tag("Overtrade", "#FFB547", "HABIT", "overtrad, over trad")
    fomo = tag("FOMO", "#FFB547", "HABIT", "fomo, chased, chasing")
    account = Account(
        id=account_id,
        name="Demo book",
        broker="Demo",
        currency="INR",
        source_timezone="Asia/Kolkata",
        initial_balance=200000,
        plan=PLAN,
        tags=[a_plus, overtrade, fomo],
        capital_events=[
            CapitalEvent(
                id=_id("deposit"),
                event_type="DEPOSIT",
                amount=200000,
                event_date=datetime.combine(start, time(9), ZONE).astimezone(UTC),
                notes="Opening balance",
            )
        ],
    )

    number = 0
    for offset in range(DAYS):
        day = start + timedelta(days=offset)
        count = pick.choices([0, 1, 2, 3], [45, 30, 18, 7])[0]
        if day.weekday() >= 5:
            continue
        minutes = sorted(pick.sample(range(15, 350, 5), count))
        for order, minute in enumerate(minutes):
            strategy = pick.choices(list(STRATEGIES), [s[0] for s in STRATEGIES.values()])[0]
            rushed = order == 2 or pick.random() < 0.12
            win = pick.random() < STRATEGIES[strategy][1] - (0.25 if rushed else 0)
            amount = pick.triangular(600, 5200, 1900) if win else -pick.triangular(500, 2900, 1500)
            result = pick.choices(
                ["TP", "TRAILING_SL", "MANUAL_CLOSE"] if win else ["SL", "MANUAL_CLOSE"],
                [5, 3, 2] if win else [8, 2],
            )[0]
            symbol = pick.choice(list(SYMBOLS))
            closed = datetime.combine(day, time(9, 15), ZONE) + timedelta(minutes=minute)
            closed = closed.astimezone(UTC)
            trade = Trade(
                id=_id(f"trade-{number}"),
                ticket=f"DEMO-{number + 1:04d}",
                source="MANUAL",
                result=result,
                strategy=strategy,
                is_progress_eligible=True,
                symbol=symbol,
                trade_type=pick.choice(["BUY", "SELL"]),
                quantity=SYMBOLS[symbol],
                close_time=closed,
                created_at=closed,
                updated_at=closed,
                net_pnl=round(amount, 2),
            )
            if rushed:
                trade.tags.append(overtrade if order == 2 else fomo)
            elif win and pick.random() < 0.3:
                trade.tags.append(a_plus)
            if pick.random() < 0.55:
                trade.annotation = TradeAnnotation(
                    notes=pick.choice(WIN_NOTES if win else LOSS_NOTES),
                    rating=pick.randint(3, 5) if win and not rushed else pick.randint(1, 4),
                    updated_at=closed,
                )
            account.trades.append(trade)
            number += 1

    engine = create_engine(f"sqlite:///{path}")
    Base.metadata.create_all(engine)
    with Session(engine) as session:
        session.add(account)
        session.commit()
    engine.dispose()
