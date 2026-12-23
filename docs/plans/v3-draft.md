# TradePulse v3

Status, 23 December 2026: steps 1 to 4 and the new look are built on branch `v3`. Steps 5 and 6 are not. The build before v3 is tagged `bef`.

## As built

- **Look.** Near-black panels with a one-pixel ring, indigo for what can be pressed, green and red for money, amber for habits, sky for progress and trailing stops. Buttons and tabs are rounded rectangles. The font is Manrope, under the SIL Open Font License. This replaces the Apple-style palette and the "leave" rows for purple and Manrope below, at the owner's request.
- **Habits.** A tag has a `kind` (label or habit) and `words`. `GET /analytics/habits` returns every habit, its totals, its places in the running total, and untagged trades whose notes contain its words. The browser draws both lines from one list of results. Old mistake categories became habits; the old column is kept.
- **Trades.** From 1024 px wide the open trade sits beside the list. Up and down arrows move through it. An unsaved review is saved when moving on.
- **Assets.** The habit icons, the empty-state drawing and the logo are original. No TraderSync file, picture, icon, code or text is in the repository.
- **CSV export.** The file holds every trade that matches the filters, with its note, plan rating, habits and tags.
- **Changed from the draft.** Habits has its own endpoint in place of `equity?exclude_tag=` and a breakdown dimension. A narrow list replaces the table while a trade is open; the table returns when it closes.
- **Shared filter bar.** Dashboard, Trades and Analytics show one bar. Its choices stay as you move between pages and clear on reload. A chart tap opens Trades with an extra filter, which goes when you leave unless you change a filter there. Every figure uses the ledger's own query, and dates follow the book's timezone.
- **Imported comments.** The journal parser reads every comment column and puts each comment on its own line. A second sheet and an unusual result word are named on the last lines.
- **Habits of your own.** Add habit takes any name, on the Habits page and wherever a trade is tagged.
- **Trading plan.** A book has a free-text plan, set in Settings and shown beside the plan rating of an open trade.
- **Not built.** Rules checked per trade, the day summary in the open trade, and login.

## What v3 is

v2 answers "how much did I make?". v3 answers "which habit is costing me, and what happens if I stop?". The reference is [TraderSync](https://tradersync.com/), measured on six public pages at 1440 × 900: home, trading journal, app, Cypher, backtester and pricing. We take its structure, density and colour roles. We do not take its code, words, pictures, icons or logo.

Three things change. Trades becomes a list with the open trade beside it, so reading ten trades no longer means opening and closing a drawer ten times. One filter bar stays put across Dashboard, Trades and Analytics. A new Habits view totals what each tagged habit cost.

It builds on what exists: the FastAPI service, the tag tables, the trade detail content, the calendar, and the breakdown endpoint.

## What TraderSync does

The app screens on these pages are marketing mock-ups. The signed-in app was not opened, so its real behaviour is unverified.

| Part | Measured |
| --- | --- |
| Page ground | `#000000`, then `#090909`, `#0d0d0d`, `#141414` for panels |
| Lines | `#1f1f1f` and `#262626`, or white at 5 to 12% |
| Accent | `#6563f0` buttons, `#8b8af5` outlines, `#a5a4f6` text on dark |
| Money | Green `#0ac297`, red `#ff6b72` |
| Text | `#ffffff`, `#e6e6e6`, `#cacaca`, `#9c9c9c`, `#8a8a8a` |
| Font | Manrope, self-hosted, one file; mostly weights 500 and 600 |
| Type size | Mock-up text 11 to 13.5 px, page text 15.5 to 16 px |
| Corners | 6 to 10 px inside the app, 12 px on buttons, 50% on dots |
| Buttons | 44 px high, 15.5 px at weight 600, 20 px side padding |
| Depth | A 1 px inner ring in place of a border; one soft purple glow behind a section |
| Built with | Astro, plain CSS files, small scripts per section |

### Layouts worth learning from

1. **Trade review.** Three columns: a narrow list of trades, a summary with tabs (Overview, Strategy, Risk, Notes), then the chart above its fills.
2. **Dashboard.** An icon rail, one row of filters, five small figures, then a grid whose largest item is the month calendar with week totals.
3. **Small panels.** Each has a short label, one figure and a coloured change beside it.
4. **Tags with roles.** Setups are violet and cyan. Mistakes are amber. The two are never mixed in one list.
5. **A sentence beside the chart.** One plain finding with its number, placed on the thing it describes.
6. **Rules as a checklist.** Each rule of the plan shows kept or broken, and what breaking it cost.

## What we take, change and leave

| TraderSync | v3 |
| --- | --- |
| List beside the open trade | Take, on screens 1024 px and wider. Phones keep the full-screen trade. |
| Filters above everything | Take, as one bar: dates, strategy, side, exit, habit. |
| Calendar as the largest item | Change: it stays one tab, because one panel at a time was asked for. Stronger cell colour and week totals. |
| Setup and mistake tags | Take. Habits are amber, strategies are neutral. |
| "Your month without your worst habit" | Take. This is the main new feature. |
| Plan rules, kept or broken | Take a small version: two rules the data can check. |
| Finding in a sentence | Change: fixed arithmetic with its sample size, no AI. |
| Price chart, fills, replay, Level 2 | Leave. The journal does not record prices. |
| 11 px text | Leave. 13 px is the smallest here, and phones are the main device. |
| Purple accent and glow | Take the role, with our own values: one indigo for what can be pressed, one faint glow at the top. |
| Manrope | Take. It is open-licensed, and only the Latin files download. |

## Screens

### Trades

```
[ dates ][ strategy ][ side ][ exit ][ habit ]            [ Export ]
┌ list, 22rem ───────┐┌ open trade ─────────────────────────────────┐
│ 23 Dec  TP    +500 ││ +₹500.00   TP   radar   BUY        ‹   ›    │
│ 14 Dec  TSL   +233 ││ Habits  [Overtrade] [FOMO] [+]              │
│ 11 Dec  SL  -1,977 ││ Note    ...................................  │
│ ...                ││ That day: 3 trades, net -₹420               │
└────────────────────┘└─────────────────────────────────────────────┘
```

Up and down arrows move through the list. The table stays as a second view for sorting and wide comparison.

### Habits, a new tab in Analytics

- One row per habit: trades, net P&L, win rate, average result.
- Pick a habit to see two running totals: as traded, and without those trades. The gap is the cost.
- Say "too few to judge" below 10 trades.
- State that removing trades is arithmetic, not a prediction.

### Add trade

One more row under Note: habit buttons, off by default. Typing a known word such as "fomo" in the note suggests its habit. Nothing is tagged without a tap.

### Rules, in Settings and on the dashboard

Two rules the data can already check: most trades in a day, and stop after a set number of losses in a row. The dashboard shows how many days each was kept this month.

## Backend work

| Change | Where |
| --- | --- |
| `kind` on tags: habit or label | Alembic migration, `models/tag.py` |
| `tag` as a breakdown dimension and a trade filter | `analytics` and `trades` services |
| Running total without a tag | `GET /analytics/equity?exclude_tag=` |
| Two rule fields on a book, and days kept | `accounts`, `analytics` |
| CSV export of every filtered trade | `trades` export; built |
| Login, before anyone hosts it online | Not designed yet; see the questions below |

Python and SQLite stay. A single-user journal gains nothing from a second language or a document database. PostgreSQL becomes worth it when several people share one hosted copy.

## Not in v3

AI coach, broker sync, backtesting, market replay, price charts, sharing links, a light theme.

## Order of work

1. Tag kinds, tag filter and tag breakdown, with tests.
2. Habit buttons in Add trade and in the trade detail.
3. Habits tab.
4. Trades list with the open trade beside it.
5. Shared filter bar.
6. Rules.

Steps 1 to 3 are useful alone, so v3 can stop there.

## Done when

- A trade with a habit takes one more tap than a trade without one.
- The Habits totals match a hand calculation in a test.
- Reading the next trade takes one key or one tap.
- No page scrolls at 1024 × 700 or wider, and nothing scrolls sideways at 390.
- Text contrast is at least 4.5:1.
- Startup JavaScript stays under 130 kB gzipped.
- Only made-up trades appear in the repository.

## Questions to settle first

1. Which habits should be ready to tap on day one? Suggested: Overtrade, FOMO, Against trend, Moved SL.
2. Will it stay on one computer, or be hosted so it opens on a phone anywhere? Hosting needs login first.
3. Should imported trades count toward the 100? Today only typed trades do.

## As built after the first share, December 2026

- **Win rate** opens beside Net P&L on the dashboard, asked for by the trader. The strip below now shows the average win and loss in its place.
- **Login and demo:** see [the design](login-demo-deploy.md) and [the Vercel guide](../deploy-vercel.md).
- **Imports:** a journal row is known by its day and amount, not its row number, so next month's sheet adds new trades. Unreadable amounts and dates are marked as invalid instead of turning into zero. MetaTrader's repeated Time and Price headings are read in order. A file can have 10,000 rows.
- **Known limit:** if two rows of a sheet share a day and an amount, removing one and importing again cannot tell which was removed. Correcting an amount in the sheet adds the corrected row as a new trade.
