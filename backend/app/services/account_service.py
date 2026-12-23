from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.exceptions import DuplicateException, NotFoundException
from app.models.account import Account
from app.schemas.account import AccountCreate, AccountUpdate


class AccountService:
    @staticmethod
    async def get_all_accounts(db: AsyncSession, include_inactive: bool = False) -> list[Account]:
        query = select(Account)
        if not include_inactive:
            query = query.where(Account.is_active.is_(True))
        query = query.order_by(Account.created_at.asc())
        result = await db.execute(query)
        return list(result.scalars().all())

    @staticmethod
    async def get_account(db: AsyncSession, account_id: str) -> Account:
        result = await db.execute(select(Account).where(Account.id == account_id))
        account = result.scalar_one_or_none()
        if not account:
            raise NotFoundException(f"Account with ID '{account_id}' was not found")
        return account

    @staticmethod
    async def create_account(db: AsyncSession, data: AccountCreate) -> Account:
        # Check name uniqueness among active accounts
        existing = await db.execute(
            select(Account).where(Account.name == data.name, Account.is_active.is_(True))
        )
        if existing.scalars().first():
            raise DuplicateException(f"An active account with name '{data.name}' already exists")

        account = Account(
            name=data.name,
            broker=data.broker,
            account_number=data.account_number,
            currency=data.currency or "INR",
            source_timezone=data.source_timezone or "UTC",
            initial_balance=data.initial_balance,
        )
        db.add(account)
        await db.commit()
        await db.refresh(account)
        return account

    @staticmethod
    async def update_account(db: AsyncSession, account_id: str, data: AccountUpdate) -> Account:
        account = await AccountService.get_account(db, account_id)

        if data.name is not None and data.name != account.name:
            existing = await db.execute(
                select(Account).where(
                    Account.name == data.name,
                    Account.id != account_id,
                    Account.is_active.is_(True),
                )
            )
            if existing.scalars().first():
                raise DuplicateException(
                    f"An active account with name '{data.name}' already exists"
                )
            account.name = data.name

        if "broker" in data.model_fields_set:
            account.broker = (data.broker or "").strip() or None
        if data.account_number is not None:
            account.account_number = data.account_number
        if data.currency is not None:
            account.currency = data.currency
        if data.source_timezone is not None:
            account.source_timezone = data.source_timezone
        if data.initial_balance is not None:
            account.initial_balance = data.initial_balance
        if "plan" in data.model_fields_set:
            account.plan = (data.plan or "").strip() or None
        if data.is_active is not None:
            account.is_active = data.is_active

        await db.commit()
        await db.refresh(account)
        return account

    @staticmethod
    async def delete_account(db: AsyncSession, account_id: str) -> bool:
        account = await AccountService.get_account(db, account_id)
        await db.delete(account)
        await db.commit()
        return True
