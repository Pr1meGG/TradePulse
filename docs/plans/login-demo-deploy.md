# Login, demo and Vercel

One codebase, two Vercel projects. They share no database and no secrets.

| | Demo | Private |
|---|---|---|
| Who | Anyone | One trader, after signing in |
| Data | Made up in code at start-up | Its own Postgres database |
| Changes | Refused | Saved |

## Modes

`APP_MODE` picks one of three:

- `local` (default): this computer, no login. Works as before.
- `private`: every API path except sign-in and health needs a session.
- `demo`: read only, made-up trades.

The app refuses to start when the setup is unsafe: `local` on Vercel, `private` on Vercel without
Postgres, or `demo` with a hosted database address set. A missing `APP_MODE` on Vercel is an error,
never an open journal.

## Login

- One login per installation. There is no sign-up page and no reset email. The owner sets the login
  ID and password from a terminal, where the password is typed hidden.
- Passwords are stored as scrypt hashes (N=2^16, r=8, p=2) with a random salt. 12 characters minimum.
- A session is a random 256-bit token in a `__Host-` cookie: HttpOnly, Secure, SameSite=Strict. The
  database keeps only its SHA-256. It ends after 14 idle days or 30 days in total.
- Signing out ends that session. Changing the password ends every other one.
- Wrong login ID and wrong password give the same answer and take the same time.
- Limits live in the database, because serverless instances share no memory: 5 tries per address in
  15 minutes, and 100 in total. The attempt is written before the password is checked, so parallel
  requests cannot slip past. The total limit means an attacker could block new sign-ins for a while.
  Devices already signed in keep working.

## Guard rails

- The check is one middleware that denies by default and runs before a request body is read. A new
  endpoint is protected without anyone remembering to protect it.
- A change must come from the same site (`Sec-Fetch-Site`, else `Origin`).
- API docs, CORS and error details are off outside `local`. Replies are `no-store`.
- Uploads stop at 4 MB on Vercel, whose own limit is 4.5 MB.
- The page has a content security policy and cannot be framed.

## Demo

The trades are generated at start-up into a temporary SQLite file, then opened read only. So a write
is refused twice: by the middleware, and by SQLite. The page shows a Demo badge.

## Moving the journal

`python -m app.manage online` asks for the database address (hidden), creates the tables, copies the
local SQLite journal into an empty Postgres database, compares row counts and the net total, then
asks for the login. It only reads the local file. It refuses a target that already has a book.

## Not built

Several users, password reset by email, two-factor codes, saving changes in the demo.

## Done when

- Every API route without a session answers 401 in private mode, proved over the full route list.
- Tests cover limits, expiry, sign-out, password change, cross-site requests and unsafe setups.
- Migrations, the copy and the app's own tests run on a real Postgres.
- The demo refuses every write and holds no real data.
