from datetime import datetime


class RowValidator:
    """Validates individual normalized trade candidate fields according to financial rules."""

    @staticmethod
    def validate_candidate(
        ticket: str | None,
        symbol: str | None,
        trade_type: str | None,
        quantity: float | None,
        open_time: datetime | None,
        open_price: float | None,
        close_time: datetime | None,
        close_price: float | None,
        gross_pnl: float | None,
        net_pnl: float | None,
        require_execution_fields: bool = True,
    ) -> list[str]:
        errors: list[str] = []

        if not ticket or not str(ticket).strip():
            errors.append("Ticket identifier is missing or empty")

        if require_execution_fields:
            if not symbol or not str(symbol).strip():
                errors.append("Trading symbol / instrument is missing or empty")

            if not trade_type or str(trade_type).upper() not in {"BUY", "SELL"}:
                errors.append(f"Invalid trade type '{trade_type}'. Must be 'BUY' or 'SELL'")

            if quantity is None or quantity <= 0:
                errors.append(f"Invalid quantity/lot size '{quantity}'. Must be greater than 0")

            if open_price is None or open_price <= 0:
                errors.append(f"Invalid open price '{open_price}'. Must be greater than 0")

            if close_price is None or close_price <= 0:
                errors.append(f"Invalid close price '{close_price}'. Must be greater than 0")

            if open_time is None:
                errors.append("Open timestamp is missing or could not be parsed")

            if gross_pnl is None:
                errors.append("Gross P&L is missing")
        else:
            if trade_type is not None and str(trade_type).upper() not in {"BUY", "SELL"}:
                errors.append(f"Invalid trade type '{trade_type}'. Must be 'BUY' or 'SELL'")

            if quantity is not None and quantity <= 0:
                errors.append(f"Invalid quantity/lot size '{quantity}'. Must be greater than 0")

            if open_price is not None and open_price <= 0:
                errors.append(f"Invalid open price '{open_price}'. Must be greater than 0")

            if close_price is not None and close_price <= 0:
                errors.append(f"Invalid close price '{close_price}'. Must be greater than 0")

        if close_time is None:
            errors.append("Close timestamp is missing or could not be parsed")

        if open_time and close_time and close_time < open_time:
            errors.append(
                f"Close time ({close_time.isoformat()}) cannot be before open time ({open_time.isoformat()})"
            )

        if net_pnl is None:
            errors.append("Net P&L is missing")

        return errors
