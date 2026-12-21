from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import NotFoundException
from app.models.account import Account
from app.models.capital_event import CapitalEvent
from app.schemas.capital_event import CapitalEventCreate


class CapitalEventService:
    @staticmethod
    async def get_capital_events(db: AsyncSession, account_id: str) -> list[CapitalEvent]:
        account = await db.get(Account, account_id)
        if not account:
            raise NotFoundException(f"Account with ID '{account_id}' was not found")

        query = (
            select(CapitalEvent)
            .where(CapitalEvent.account_id == account_id)
            .order_by(CapitalEvent.event_date.desc())
        )
        result = await db.execute(query)
        return list(result.scalars().all())

    @staticmethod
    async def create_capital_event(
        db: AsyncSession, account_id: str, data: CapitalEventCreate
    ) -> CapitalEvent:
        account = await db.get(Account, account_id)
        if not account:
            raise NotFoundException(f"Account with ID '{account_id}' was not found")

        event = CapitalEvent(
            account_id=account_id,
            event_type=data.event_type,
            amount=data.amount,
            event_date=data.event_date,
            notes=data.notes,
        )
        db.add(event)
        await db.commit()
        await db.refresh(event)
        return event

    @staticmethod
    async def get_owned_capital_event(
        db: AsyncSession, event_id: str, account_id: str
    ) -> CapitalEvent:
        """Fetch a capital event strictly scoped to the supplied account.

        Unknown and cross-account IDs both yield 404 (no existence leak).
        """
        query = select(CapitalEvent).where(
            CapitalEvent.id == event_id, CapitalEvent.account_id == account_id
        )
        result = await db.execute(query)
        event = result.scalar_one_or_none()
        if not event:
            raise NotFoundException(f"Capital event with ID '{event_id}' was not found")
        return event

    @staticmethod
    async def delete_capital_event(
        db: AsyncSession, event_id: str, account_id: str
    ) -> bool:
        event = await CapitalEventService.get_owned_capital_event(
            db, event_id, account_id
        )

        await db.delete(event)
        await db.commit()
        return True
