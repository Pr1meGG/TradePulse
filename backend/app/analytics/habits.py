"""What each habit cost: plain sums over the trades that carry its tag."""

import re

from app.analytics.kpi import KPICalculator
from app.models.tag import Tag
from app.models.trade import Trade
from app.schemas.analytics import HabitItem, HabitMention, HabitPoint, HabitReport


def words_pattern(words: str | None) -> re.Pattern[str] | None:
    """Match a comma-separated list at the start of a word, so "overtrad" finds "overtrading"."""
    found = [re.escape(word.strip()) for word in (words or "").split(",") if word.strip()]
    return re.compile(rf"\b(?:{'|'.join(found)})", re.IGNORECASE) if found else None


def build_habit_report(trades: list[Trade], habits: list[Tag]) -> HabitReport:
    """``trades`` must be in closing order, with their tags and notes loaded."""
    pnls = [float(trade.net_pnl) for trade in trades]
    tag_ids = [{tag.id for tag in trade.tags} for trade in trades]
    items: list[HabitItem] = []
    for habit in habits:
        positions = [i for i, tags in enumerate(tag_ids) if habit.id in tags]
        kpis = KPICalculator.calculate([pnls[i] for i in positions])
        pattern = words_pattern(habit.words)
        mentions = [
            HabitMention(
                trade_id=trade.id,
                close_time=trade.close_time,
                net_pnl=pnls[i],
                note=trade.annotation.notes,
            )
            for i, trade in enumerate(trades)
            if pattern
            and habit.id not in tag_ids[i]
            and trade.annotation
            and trade.annotation.notes
            and pattern.search(trade.annotation.notes)
        ]
        items.append(
            HabitItem(
                tag_id=habit.id,
                name=habit.name,
                color=habit.color,
                words=habit.words,
                trade_count=len(positions),
                net_pnl=round(sum(pnls[i] for i in positions), 2),
                win_rate=kpis.win_rate if positions else None,
                average_pnl=round(sum(pnls[i] for i in positions) / len(positions), 2)
                if positions
                else None,
                positions=positions,
                mentions=mentions,
            )
        )
    # The most expensive habit first, and unused ones last.
    items.sort(key=lambda item: (item.trade_count == 0, item.net_pnl, item.name.lower()))
    return HabitReport(
        net_pnl=round(sum(pnls), 2),
        points=[
            HabitPoint(close_time=trade.close_time, pnl=pnl)
            for trade, pnl in zip(trades, pnls, strict=True)
        ],
        habits=items,
    )
