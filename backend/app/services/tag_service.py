from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import DuplicateException, NotFoundException, ValidationException
from app.models.account import Account
from app.models.tag import Tag
from app.models.trade import Trade
from app.schemas.tag import TagCreate, TagUpdate


class TagService:
    @staticmethod
    async def get_account_tags(db: AsyncSession, account_id: str) -> list[Tag]:
        res = await db.execute(
            select(Tag).where(Tag.account_id == account_id).order_by(Tag.name.asc())
        )
        return list(res.scalars().all())

    @staticmethod
    async def create_tag(db: AsyncSession, account_id: str, data: TagCreate) -> Tag:
        # The target account must exist; otherwise the insert would surface as
        # an FK IntegrityError (HTTP 500) instead of a clean 404.
        account = await db.get(Account, account_id)
        if not account:
            raise NotFoundException(f"Account with ID '{account_id}' was not found")

        name = data.name.strip()
        existing = await db.execute(
            select(Tag).where(Tag.account_id == account_id, Tag.name == name)
        )
        if existing.scalar_one_or_none():
            raise DuplicateException(f"Tag '{name}' already exists for this account")

        tag = Tag(
            account_id=account_id,
            name=name,
            color=data.color.strip() if data.color else "#3B82F6",
            kind=data.kind,
            words=(data.words or "").strip() or None,
        )
        db.add(tag)
        await db.commit()
        await db.refresh(tag)
        return tag

    @staticmethod
    async def get_owned_tag(db: AsyncSession, tag_id: str, account_id: str) -> Tag:
        """Fetch a tag strictly scoped to the supplied account (mutation path).

        Unknown and cross-account IDs both yield 404 (no existence leak).
        """
        query = select(Tag).where(Tag.id == tag_id, Tag.account_id == account_id)
        res = await db.execute(query)
        tag = res.scalar_one_or_none()
        if not tag:
            raise NotFoundException(f"Tag with ID '{tag_id}' was not found")
        return tag

    @staticmethod
    async def update_tag(
        db: AsyncSession, tag_id: str, data: TagUpdate, account_id: str
    ) -> Tag:
        tag = await TagService.get_owned_tag(db, tag_id, account_id)

        if data.name is not None:
            name = data.name.strip()
            if not name:
                raise ValidationException("Tag name cannot be empty")
            if name != tag.name:
                dup_res = await db.execute(
                    select(Tag).where(
                        Tag.account_id == tag.account_id,
                        Tag.name == name,
                        Tag.id != tag_id,
                    )
                )
                if dup_res.scalar_one_or_none():
                    raise DuplicateException(f"Tag '{name}' already exists for this account")
                tag.name = name

        if data.color is not None:
            color = data.color.strip()
            if not color:
                raise ValidationException("Tag color cannot be empty")
            tag.color = color

        if data.kind is not None:
            tag.kind = data.kind
        if "words" in data.model_fields_set:
            tag.words = (data.words or "").strip() or None

        await db.commit()
        await db.refresh(tag)
        return tag

    @staticmethod
    async def add_to_trades(
        db: AsyncSession, tag_id: str, trade_ids: list[str], account_id: str
    ) -> int:
        """Tag many trades at once. Trades that have the tag, or are not in the book, are left."""
        tag = await TagService.get_owned_tag(db, tag_id, account_id)
        wanted = set(trade_ids)
        res = await db.execute(
            select(Trade)
            .where(Trade.account_id == account_id, Trade.id.in_(wanted))
            .options(selectinload(Trade.tags))
        )
        added = 0
        for trade in res.scalars():
            if tag not in trade.tags:
                trade.tags.append(tag)
                added += 1
        await db.commit()
        return added

    @staticmethod
    async def delete_tag(
        db: AsyncSession, tag_id: str, account_id: str
    ) -> bool:
        tag = await TagService.get_owned_tag(db, tag_id, account_id)
        await db.delete(tag)
        await db.commit()
        return True

