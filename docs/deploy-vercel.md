# Put TradePulse on Vercel

Two projects from the same repository:

| Project | `APP_MODE` | Database | Who sees it |
|---|---|---|---|
| Demo, for a portfolio | `demo` | None. Made-up trades, read only | Anyone |
| Private journal | `private` | Its own Postgres | One person, after signing in |

`vercel.json` uses [Vercel Services](https://vercel.com/docs/services), which is in beta. It serves the page and the API from one address. The [demo](https://tradepulse-demo.vercel.app) runs this way. The private journal has not been deployed yet, so check it with a preview deployment first.

## Demo

1. In Vercel, import the repository as a new project. If it asks for a framework preset, choose Services.
2. Add one environment variable: `APP_MODE` = `demo`. Do not add a database address. The demo refuses to start with one.
3. Deploy. Check that the header says Demo and that adding a trade is refused.

## Private journal

1. Create a Postgres database at a host such as Neon, in the region nearest the trader. Copy its address (`postgresql://...`).
2. On the computer that holds the journal, make a backup, then set up the database. Both commands run in `backend/` with the virtual environment active.

   ```sh
   python -m app.core.backup
   ```

   ```sh
   python -m app.manage online
   ```

   It asks for the address, offers to copy the local journal, checks the counts and the net total, then asks for a login ID and a password. What you type for the address and password stays hidden. The local journal is only read.
3. Import the repository into a second Vercel project. Add these variables for Production only, and mark the address as sensitive:
   - `APP_MODE` = `private`
   - `DATABASE_URL` = the address
4. In the project's settings, set the function region to the one beside the database.
5. Deploy, sign in, and compare the trade count and net P&L with the local journal.
6. From then on use only the online journal. The two copies do not sync.

Send the login ID and the password to the trader separately. They can change the password in Settings, under Login.

## Later

- **Forgotten password:** run `python -m app.manage online` again, answer N to copying, and set a new one. Every device is signed out.
- **Backups:** the daily SQLite copy does not run online. Turn on the database host's backups, and export a CSV now and then.
- **Updates that change the database:** run `python -m app.manage online` and answer N to copying before you deploy. Press Ctrl+C at the login question to keep the current one.
- **Uploads:** files up to 4 MB, because Vercel refuses larger requests.
- **Too many wrong passwords:** five from one address stop that address for 15 minutes. A hundred in total stop every new sign-in for the same time. Devices already signed in carry on.

## If it does not start

The function log names the reason. The usual ones: `APP_MODE` is missing, `private` has no Postgres address, or `demo` has one.
