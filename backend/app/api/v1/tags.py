from fastapi import APIRouter, Depends, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.exceptions import ValidationException
from app.schemas.common import APIResponse
from app.schemas.tag import TagCreate, TagResponse, TagTrades, TagUpdate
from app.services.tag_service import TagService

router = APIRouter(prefix="/tags", tags=["Tags"])


@router.get("", response_model=APIResponse[list[TagResponse]])
async def list_tags(
    account_id: str,
    db: AsyncSession = Depends(get_db),
):
    tags = await TagService.get_account_tags(db, account_id)
    return APIResponse(
        success=True,
        data=[TagResponse.model_validate(t) for t in tags],
    )


@router.post("", response_model=APIResponse[TagResponse], status_code=status.HTTP_201_CREATED)
async def create_tag(
    data: TagCreate,
    account_id: str | None = None,
    db: AsyncSession = Depends(get_db),
):
    target_account_id = data.account_id or account_id
    if not target_account_id:
        raise ValidationException("account_id is required to create a tag")
    tag = await TagService.create_tag(db, target_account_id, data)
    return APIResponse(
        success=True,
        data=TagResponse.model_validate(tag),
    )


@router.patch("/{tag_id}", response_model=APIResponse[TagResponse])
async def update_tag(
    tag_id: str,
    data: TagUpdate,
    account_id: str,
    db: AsyncSession = Depends(get_db),
):
    tag = await TagService.update_tag(db, tag_id, data, account_id=account_id)
    return APIResponse(
        success=True,
        data=TagResponse.model_validate(tag),
    )


@router.post("/{tag_id}/trades", response_model=APIResponse[dict])
async def add_tag_to_trades(
    tag_id: str,
    data: TagTrades,
    account_id: str,
    db: AsyncSession = Depends(get_db),
):
    added = await TagService.add_to_trades(db, tag_id, data.trade_ids, account_id)
    return APIResponse(success=True, data={"added": added})


@router.delete("/{tag_id}", response_model=APIResponse[dict])
async def delete_tag(
    tag_id: str,
    account_id: str,
    db: AsyncSession = Depends(get_db),
):
    await TagService.delete_tag(db, tag_id, account_id=account_id)
    return APIResponse(
        success=True,
        data={"deleted": True, "tag_id": tag_id},
    )

