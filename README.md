# TradePulse

TradePulse is a trading journal for reviewing closed trades. I built it for a trader friend who wanted to log the first 100 trades by hand and see which strategies worked, how losses accumulated, and what changed over time.

## From a trade to a result

- Log a trade with its strategy, exit reason and notes, or import a supported MT4/MT5 CSV or XLSX statement.
- Review invalid rows and duplicate tickets before confirming an import. Roll back a batch if needed.
- Filter the ledger by date, symbol or exit result. Export the full set of matching trades to CSV, including matches beyond the current page.
- Review net P&L, profit factor, drawdown and the equity curve for each account. Compare results by strategy and inspect the performance calendar.

The interface displays amounts in INR without currency conversion. Use INR-denominated values for accurate labels.

## Screenshots

![Dashboard](docs/screenshots/dashboard.png)

![Add Trade](docs/screenshots/add-trade.png)

![Ledger](docs/screenshots/ledger.png)

![Analytics](docs/screenshots/analytics.png)

## How it works

FastAPI calculates performance metrics on the server. SQLAlchemy stores trades in SQLite by default, and Alembic manages schema changes. The React 19 and TypeScript client uses TanStack Query for API data, Tailwind CSS for styling and plain SVG and CSS for charts.

## Run locally

Use Python 3.11+ and Node.js 22.12+. From the project root, start the API in one terminal.

```sh
cd backend
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

In a second terminal, start the frontend.

```sh
cd frontend
npm ci
npm run dev
```

Open [TradePulse](http://localhost:5173), create an account and add a trade, or import the [sample statement](backend/tests/fixtures/sanitized_mt_trades.csv).

## Backups

While the API runs, it copies the SQLite journal once a day into `backend/backups/` and keeps the last 14. To make a copy now, run this in `backend/` with the virtual environment active.

```sh
python -m app.core.backup
```

To restore, stop the API, move `tradepulse.db` and any `tradepulse.db-wal` and `tradepulse.db-shm` beside it to a safe place, then copy a backup to `tradepulse.db`.

There is no login yet, so do not put the API on a public address.

## Verification

A local run passed 168 pytest tests and 121 Vitest tests.

Run `python -m pytest` in `backend/` with the virtual environment active and `npm test` in `frontend/`.

## Privacy

The repository holds made-up test data only. Real trading statements, workbooks, databases and credentials stay outside version control. Tests generate Excel data in memory from the sample CSV.

## License

[MIT](LICENSE)
