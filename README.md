# TradePulse

TradePulse is a trading journal for reviewing closed trades. I built it for a trader friend who wanted to log the first 100 trades by hand and see which strategies worked, how losses accumulated, and what changed over time.

**[Try the live demo](https://tradepulse-demo.vercel.app)**. It holds made-up trades and is read only, so nothing you do there is saved.

## From a trade to a result

- Log a trade with its strategy, exit reason and notes, or import a supported MT4/MT5 CSV or XLSX statement.
- Review invalid rows and duplicate tickets before confirming an import. Roll back a batch if needed.
- Filter by date, symbol, strategy, side, exit, habit or tag. The same filters apply on the dashboard, ledger and analytics. Export the full set of matching trades to CSV, including matches beyond the current page.
- Import a hand-kept journal sheet with its comments. Each comment gets its own line in the trade's note.
- Write your trading plan in Settings and see it beside each trade as you rate it.
- Open the dashboard on net P&L and win rate, then review profit factor, drawdown and the equity curve for each account. Compare results by strategy and inspect the performance calendar.

The interface displays amounts in INR without currency conversion. Use INR-denominated values for accurate labels.

## Screenshots

![Dashboard](docs/screenshots/dashboard.png)

![Add Trade](docs/screenshots/add-trade.png)

![Ledger](docs/screenshots/ledger.png)

![Analytics](docs/screenshots/analytics.png)

![Habits](docs/screenshots/habits.png)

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

## Put it online

One codebase runs as a [public demo](https://tradepulse-demo.vercel.app) with made-up trades, or as a private journal behind a login. [The Vercel guide](docs/deploy-vercel.md) covers both.

## Share it for a while

With the API running, build the app, serve it, and open a Cloudflare quick tunnel in another terminal. This needs `cloudflared` and no account.

```sh
cd frontend
npm run build && npm run preview
```

```sh
cloudflared tunnel --url http://localhost:4173
```

Out of the box there is no login: anyone with the link can read, change and delete the journal. To ask for one, set it once, then start the API in private mode before you open the tunnel. Each tunnel gets a new link, so stop it when you are done.

```sh
python -m app.manage login
APP_MODE=private uvicorn app.main:app --port 8000 --no-proxy-headers
```

In private mode the journal opens only over HTTPS, through the tunnel.

## Verification

A local run passed 288 pytest tests and 153 Vitest tests.

Run `python -m pytest` in `backend/` with the virtual environment active and `npm test` in `frontend/`.

## Privacy

The repository holds made-up test data only. Real trading statements, workbooks, databases and credentials stay outside version control. Tests generate Excel data in memory from the sample CSV.

## License

[MIT](LICENSE)
