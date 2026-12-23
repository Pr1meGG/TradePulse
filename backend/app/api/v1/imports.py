from fastapi import APIRouter, Depends, File, Form, Query, Request, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.database import get_db
from app.core.exceptions import ValidationException
from app.schemas.common import APIMeta, APIResponse
from app.schemas.import_batch import (
    ImportBatchResponse,
    ImportCommitResponse,
    ImportPreviewResponse,
)
from app.services.import_service import ImportService

router = APIRouter(prefix="/imports", tags=["Imports"])
settings = get_settings()


@router.post(
    "/preview", response_model=APIResponse[ImportPreviewResponse], status_code=status.HTTP_200_OK
)
async def preview_import(
    request: Request,
    account_id: str = Form(...),
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
):
    if not file.filename:
        raise ValidationException("Upload file must have a filename")

    # Cheap pre-flight: reject known-oversized requests before buffering the
    # body. Content-Length is client-controlled, so this is a fast-path guard
    # only; the post-read size check below remains authoritative, and requests
    # without a usable Content-Length simply fall through to it.
    declared_size = request.headers.get("content-length")
    if declared_size and declared_size.isdigit():
        if int(declared_size) > settings.MAX_UPLOAD_SIZE_BYTES:
            raise ValidationException(
                f"Upload exceeds the maximum allowed size of {settings.MAX_UPLOAD_SIZE_BYTES} bytes"
            )

    content = await file.read()
    if len(content) > settings.MAX_UPLOAD_SIZE_BYTES:
        raise ValidationException(
            f"File size ({len(content)} bytes) exceeds the maximum allowed size of {settings.MAX_UPLOAD_SIZE_BYTES} bytes"
        )

    preview_res = await ImportService.preview_import(
        db=db,
        account_id=account_id,
        file_content=content,
        filename=file.filename,
    )

    return APIResponse(success=True, data=preview_res)


@router.post(
    "/{batch_id}/commit",
    response_model=APIResponse[ImportCommitResponse],
    status_code=status.HTTP_200_OK,
)
async def commit_import(
    batch_id: str,
    account_id: str,
    db: AsyncSession = Depends(get_db),
):
    commit_res = await ImportService.commit_import(
        db=db, batch_id=batch_id, account_id=account_id
    )
    return APIResponse(success=True, data=commit_res)


@router.get("/{batch_id}", response_model=APIResponse[ImportBatchResponse])
async def get_import(
    batch_id: str,
    account_id: str,
    db: AsyncSession = Depends(get_db),
):
    """Account-scoped batch detail; cross-account/unknown IDs both 404."""
    batch = await ImportService.get_import_batch(db=db, batch_id=batch_id, account_id=account_id)
    return APIResponse(
        success=True,
        data=ImportBatchResponse.model_validate(batch),
    )


@router.delete("/{batch_id}", response_model=APIResponse[dict])
async def delete_import_batch(
    batch_id: str,
    account_id: str,
    db: AsyncSession = Depends(get_db),
):
    result = await ImportService.rollback_import_batch(
        db=db, batch_id=batch_id, account_id=account_id
    )
    return APIResponse(
        success=True,
        data=result,
    )


@router.get("", response_model=APIResponse[list[ImportBatchResponse]])
async def list_imports(
    account_id: str,
    page: int = Query(default=1, ge=1, le=1_000_000),
    page_size: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
):
    batches, total_count = await ImportService.get_import_batches(
        db=db, account_id=account_id, page=page, page_size=page_size
    )
    return APIResponse(
        success=True,
        data=[ImportBatchResponse.model_validate(b) for b in batches],
        meta=APIMeta(
            total_count=total_count,
            page=page,
            page_size=page_size,
        ),
    )
