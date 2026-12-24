import asyncio
import hashlib
from datetime import UTC, datetime

from sqlalchemy import delete, func, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.exceptions import (
    DuplicateException,
    IngestionException,
    NotFoundException,
    ValidationException,
)
from app.core.trade_integrity import is_legacy_custom_journal_placeholder
from app.ingestion.detector import ParserDetector
from app.ingestion.workbook import FileTooBig
from app.models.account import Account
from app.models.annotation import TradeAnnotation
from app.models.import_batch import ImportBatch
from app.models.raw_record import RawImportRecord
from app.models.trade import Trade
from app.schemas.import_batch import (
    ImportCommitResponse,
    ImportPreviewResponse,
    RawRecordPreview,
)


class ImportService:
    @staticmethod
    async def preview_import(
        db: AsyncSession,
        account_id: str,
        file_content: bytes,
        filename: str,
    ) -> ImportPreviewResponse:
        # Verify account
        acc_result = await db.execute(select(Account).where(Account.id == account_id))
        account = acc_result.scalar_one_or_none()
        if not account:
            raise NotFoundException(f"Account with ID '{account_id}' was not found")

        # Reading a large sheet takes seconds, so do it beside the other requests.
        def read_file():
            parser = ParserDetector.detect_parser(file_content, filename)
            return parser and parser.parse(file_content, filename, account.source_timezone)

        try:
            parse_result = await asyncio.to_thread(read_file)
        except FileTooBig as error:
            raise ValidationException(str(error)) from error
        if not parse_result:
            raise ValidationException(
                "This file cannot be read. Upload a MetaTrader 4 or 5 report or a trade journal sheet, as .xlsx or .csv."
            )

        if parse_result.errors and not parse_result.candidates:
            raise IngestionException(f"Ingestion parsing failed: {'; '.join(parse_result.errors)}")

        # Duplicate-file detection (account-scoped; never leaks other accounts).
        file_hash = hashlib.sha256(file_content).hexdigest()
        # Errors from a file that was only partly read must be seen before commit.
        warnings: list[str] = [*parse_result.errors, *parse_result.warnings]
        prior_hash_res = await db.execute(
            select(ImportBatch.file_hash)
            .where(ImportBatch.account_id == account_id, ImportBatch.file_hash == file_hash)
            .limit(1)
        )
        duplicate_file = prior_hash_res.scalar_one_or_none() is not None
        if duplicate_file:
            warnings.append(
                "This exact file was already uploaded to this account previously. "
                "Existing trades will be detected as duplicates and skipped on commit."
            )

        # Check existing tickets for this account to detect duplicates
        existing_tickets_res = await db.execute(
            select(Trade.ticket).where(Trade.account_id == account_id)
        )
        existing_tickets = set(existing_tickets_res.scalars().all())
        seen_tickets = set(existing_tickets)

        valid_count = 0
        duplicate_count = 0
        invalid_count = 0
        preview_records: list[RawRecordPreview] = []
        sample_errors: list[dict] = []
        row_errors_by_index: list[list[str]] = []

        for candidate in parse_result.candidates:
            is_dup = False
            row_errors = list(candidate.validation_errors)

            if not candidate.is_valid:
                invalid_count += 1
            elif not candidate.ticket:
                invalid_count += 1
                row_errors.append("Ticket identifier is missing or empty")
                candidate.is_valid = False
            elif candidate.ticket in seen_tickets:
                is_dup = True
                duplicate_count += 1
                if candidate.ticket in existing_tickets:
                    row_errors.append(
                        f"Ticket '{candidate.ticket}' already exists in this account"
                    )
                else:
                    row_errors.append(
                        f"Duplicate ticket '{candidate.ticket}' within this file"
                    )
            else:
                seen_tickets.add(candidate.ticket)
                valid_count += 1

            row_errors_by_index.append(row_errors)

            if len(preview_records) < 50:
                preview_records.append(
                    RawRecordPreview(
                        row_number=candidate.row_number,
                        ticket=candidate.ticket,
                        symbol=candidate.symbol,
                        trade_type=candidate.trade_type,
                        quantity=candidate.quantity,
                        open_time=candidate.open_time,
                        open_price=candidate.open_price,
                        close_time=candidate.close_time,
                        close_price=candidate.close_price,
                        net_pnl=candidate.net_pnl,
                        is_valid=candidate.is_valid and not is_dup,
                        is_duplicate=is_dup,
                        validation_errors=row_errors,
                    )
                )

            if row_errors and len(sample_errors) < 10:
                sample_errors.append(
                    {"row": candidate.row_number, "error": "; ".join(row_errors)}
                )

        # Create staged ImportBatch record in PREVIEW status
        batch = ImportBatch(
            account_id=account_id,
            filename=filename,
            file_hash=file_hash,
            parser_type=parse_result.parser_type,
            total_rows=parse_result.total_rows,
            valid_rows=valid_count,
            duplicate_rows=duplicate_count,
            invalid_rows=invalid_count,
            status="PREVIEW",
            error_summary={"errors": parse_result.errors, "warnings": parse_result.warnings},
        )
        db.add(batch)
        await db.flush()

        # Save raw import records for auditing
        for candidate, row_errors in zip(
            parse_result.candidates, row_errors_by_index, strict=True
        ):
            raw_rec = RawImportRecord(
                batch_id=batch.id,
                row_number=candidate.row_number,
                raw_payload={
                    **candidate.raw_payload,
                    "parsed_candidate": {
                        "ticket": candidate.ticket,
                        "symbol": candidate.symbol,
                        "trade_type": candidate.trade_type,
                        "quantity": candidate.quantity,
                        "open_time": candidate.open_time.isoformat()
                        if candidate.open_time
                        else None,
                        "open_price": candidate.open_price,
                        "stop_loss": candidate.stop_loss,
                        "take_profit": candidate.take_profit,
                        "close_time": candidate.close_time.isoformat()
                        if candidate.close_time
                        else None,
                        "close_price": candidate.close_price,
                        "duration_seconds": candidate.duration_seconds,
                        "commission": candidate.commission,
                        "taxes": candidate.taxes,
                        "swap": candidate.swap,
                        "gross_pnl": candidate.gross_pnl,
                        "net_pnl": candidate.net_pnl,
                        "notes": candidate.notes,
                        "result": candidate.result,
                        "strategy": candidate.strategy,
                    },
                },
                is_valid=candidate.is_valid,
                validation_errors=row_errors,
            )
            db.add(raw_rec)

        await db.commit()
        await db.refresh(batch)

        return ImportPreviewResponse(
            batch_id=batch.id,
            filename=filename,
            parser_type=parse_result.parser_type,
            total_rows=parse_result.total_rows,
            valid_rows=batch.valid_rows,
            duplicate_rows=duplicate_count,
            invalid_rows=invalid_count,
            preview_trades=preview_records,
            warnings=warnings,
            sample_errors=sample_errors,
        )

    @staticmethod
    async def commit_import(
        db: AsyncSession, batch_id: str, account_id: str
    ) -> ImportCommitResponse:
        # Account-scoped fetch: a batch owned by another account 404s here.
        batch = await ImportService.get_import_batch(db, batch_id, account_id=account_id)

        # Single-winner claim: the conditional UPDATE atomically transitions
        # PREVIEW -> COMMITTED or matches nothing when another transaction has
        # already committed (or is committing) this batch. The loser claims
        # nothing, inserts no trades, and gets a deterministic 400 instead of
        # an unexpected IntegrityError 500. The claim participates in the same
        # transaction as the trade inserts, so any failure rolls the status
        # transition back together with the inserts (atomicity preserved).
        claim = await db.execute(
            update(ImportBatch)
            .where(ImportBatch.id == batch.id, ImportBatch.status == "PREVIEW")
            .values(status="COMMITTED")
        )
        if claim.rowcount == 0:
            raise ValidationException(f"Import batch '{batch_id}' has already been committed")
        batch.status = "COMMITTED"

        # Existing tickets check
        existing_tickets_res = await db.execute(
            select(Trade.ticket).where(Trade.account_id == batch.account_id)
        )
        existing_tickets = set(existing_tickets_res.scalars().all())

        imported_count = 0
        duplicate_count = 0
        failed_count = 0

        # Execute atomic persistence in single transaction
        for raw_rec in batch.raw_records:
            if not raw_rec.is_valid:
                failed_count += 1
                continue

            parsed = raw_rec.raw_payload.get("parsed_candidate")
            if not parsed:
                failed_count += 1
                continue

            ticket = parsed.get("ticket")
            if not ticket:
                failed_count += 1
                continue
            if ticket in existing_tickets:
                duplicate_count += 1
                continue

            raw_close_time = parsed.get("close_time")
            raw_net_pnl = parsed.get("net_pnl")
            if not raw_close_time or raw_net_pnl is None:
                failed_count += 1
                continue

            raw_open_time = parsed.get("open_time")
            open_time = datetime.fromisoformat(raw_open_time) if raw_open_time else None
            close_time = datetime.fromisoformat(raw_close_time)

            raw_symbol = parsed.get("symbol")
            raw_trade_type = parsed.get("trade_type")
            raw_quantity = parsed.get("quantity")
            raw_open_price = parsed.get("open_price")
            raw_close_price = parsed.get("close_price")

            if is_legacy_custom_journal_placeholder(
                symbol=raw_symbol,
                ticket=ticket,
                source="IMPORT",
                quantity=raw_quantity,
                open_price=raw_open_price,
                close_price=raw_close_price,
            ):
                raw_symbol = None
                raw_trade_type = None
                raw_quantity = None
                open_time = None
                raw_open_price = None
                raw_stop_loss = None
                raw_take_profit = None
                raw_close_price = None
                raw_duration_seconds = None
                raw_commission = None
                raw_taxes = None
                raw_swap = None
                raw_gross_pnl = None
            else:
                raw_stop_loss = parsed.get("stop_loss")
                raw_take_profit = parsed.get("take_profit")
                raw_duration_seconds = parsed.get("duration_seconds")
                raw_commission = parsed.get("commission")
                raw_taxes = parsed.get("taxes")
                raw_swap = parsed.get("swap")
                raw_gross_pnl = parsed.get("gross_pnl")

            existing_tickets.add(ticket)

            # Create normalized trade record
            trade = Trade(
                account_id=batch.account_id,
                import_batch_id=batch.id,
                ticket=ticket,
                source="IMPORT",
                is_progress_eligible=False,
                is_demo=False,
                symbol=raw_symbol,
                trade_type=raw_trade_type,
                quantity=raw_quantity,
                open_time=open_time,
                open_price=raw_open_price,
                stop_loss=raw_stop_loss,
                take_profit=raw_take_profit,
                close_time=close_time,
                close_price=raw_close_price,
                duration_seconds=raw_duration_seconds,
                commission=raw_commission,
                taxes=raw_taxes,
                swap=raw_swap,
                gross_pnl=raw_gross_pnl,
                net_pnl=raw_net_pnl,
                result=parsed.get("result"),
                strategy=parsed.get("strategy"),
            )
            if parsed.get("notes"):
                trade.annotation = TradeAnnotation(notes=parsed["notes"])
            db.add(trade)
            imported_count += 1

        batch.status = "COMMITTED"
        batch.committed_at = datetime.now(UTC)
        batch.valid_rows = imported_count
        batch.duplicate_rows = duplicate_count

        await db.commit()
        await db.refresh(batch)

        return ImportCommitResponse(
            batch_id=batch.id,
            imported_count=imported_count,
            skipped_duplicate_count=duplicate_count,
            failed_count=failed_count,
            status=batch.status,
            committed_at=batch.committed_at,
        )

    @staticmethod
    async def get_import_batch(
        db: AsyncSession, batch_id: str, account_id: str
    ) -> ImportBatch:
        """Fetch an import batch strictly scoped to the supplied account.

        Cross-account or unknown batch IDs yield the same 404 (no existence leak).
        Raw records are eager-loaded for commit/rollback consumers.
        """
        query = (
            select(ImportBatch)
            .options(selectinload(ImportBatch.raw_records))
            .where(ImportBatch.id == batch_id, ImportBatch.account_id == account_id)
        )
        result = await db.execute(query)
        batch = result.scalar_one_or_none()
        if not batch:
            raise NotFoundException(f"Import batch with ID '{batch_id}' was not found")
        return batch

    @staticmethod
    async def rollback_import_batch(
        db: AsyncSession, batch_id: str, account_id: str | None = None
    ) -> dict:
        query = select(ImportBatch).where(ImportBatch.id == batch_id)
        if account_id is not None:
            query = query.where(ImportBatch.account_id == account_id)

        result = await db.execute(query)
        batch = result.scalar_one_or_none()
        if not batch:
            raise NotFoundException(f"Import batch with ID '{batch_id}' was not found")

        # Claim it first. A commit running at the same moment then fails, instead of leaving
        # trades whose import is gone.
        claim = await db.execute(
            update(ImportBatch)
            .where(ImportBatch.id == batch_id, ImportBatch.status == batch.status)
            .values(status="UNDOING")
        )
        if claim.rowcount == 0:
            await db.rollback()
            raise DuplicateException("This import was changed just now. Reload and try again.")

        # One statement for every trade of this batch: per-row deletes cost two round
        # trips a trade and time out on large imports. Annotations and tag links go
        # with them through ON DELETE CASCADE.
        trades_delete = delete(Trade).where(Trade.import_batch_id == batch_id)
        if account_id is not None:
            trades_delete = trades_delete.where(Trade.account_id == account_id)
        deleted_trades_count = (await db.execute(trades_delete)).rowcount

        # Delete the batch itself (cascades to raw_import_records)
        await db.delete(batch)

        await db.commit()

        return {
            "deleted": True,
            "batch_id": batch_id,
            "deleted_trades_count": deleted_trades_count,
        }

    @staticmethod
    async def get_import_batches(
        db: AsyncSession, account_id: str, page: int = 1, page_size: int = 20
    ) -> tuple[list[ImportBatch], int]:
        """Account-scoped batch listing with pagination metadata."""
        base_query = select(ImportBatch).where(ImportBatch.account_id == account_id)

        total_res = await db.execute(
            select(func.count()).select_from(base_query.subquery())
        )
        total_count = total_res.scalar_one()

        offset = (page - 1) * page_size
        result = await db.execute(
            base_query.order_by(ImportBatch.created_at.desc())
            .offset(offset)
            .limit(page_size)
        )
        return list(result.scalars().all()), total_count
