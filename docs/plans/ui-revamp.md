# UI revamp

## Fourth pass: Apple-style dark palette, journal import and safer storage (23 December 2026)

This section wins wherever it disagrees with the ones below. The next version is drafted in [v3-draft.md](v3-draft.md).

- **Colour.** Black ground, graphite cards that get lighter as they rise, blue for what can be pressed, green and red for money, yellow for progress and trailing stops. No navy.
- **Components.** Pill buttons that shrink slightly when pressed, filled fields without outlines, grey segmented tabs, frosted sheets and navigation. Frost turns solid when the system asks for less transparency. Text uses the system font, San Francisco on Apple devices, with Anek Latin elsewhere.
- **Add trade.** An optional note for anything. The account picker is gone from the navigation.
- **Journal import.** A blank date repeats the row above, or moves to the weekday named. A bare day number keeps its real day, and a lower one starts the next month. Target, SL and trailing SL become the result. Other words stay in the note. A note that starts with long or short sets the side, and one that names radar sets the strategy. Notes are saved with the trade.
- **Storage.** SQLite now uses a write-ahead log, full sync and enforced links between tables. The API copies the database once a day into `backups/`, checks the copy and keeps 14. The health check answers 503 when the database fails.
- **Docker.** The container backs up, migrates and then serves. Before this, a new container had no tables and could not write to its volume. Ports answer this computer only, because there is no login. The container itself has not been run, because Docker is not installed on the development machine.

## Third pass: built around the trader's own requests (22 December 2026)

This section wins wherever it disagrees with the ones below. The trader this is for asked for a simple journal: they type the first 100 trades by hand, often on a phone, and automatic entry comes later. They want TP, SL and trailing SL on every result, a radar strategy and rupees everywhere. They do not want a reason, capital, entry or exit price field, or an outcome filter.

What they need sets the order of the dashboard:

1. Net P&L and progress to 100 trades, in one navy card.
2. How trades ended, as one bar. Each result is a button that opens its trades.
3. Win rate, profit factor, expectancy and drawdown, in one quiet strip.
4. One panel at a time: Equity, Results, Strategies, Calendar, Latest trades.

Colour follows the same order: navy for the headline figure, blue for what can be pressed, green and red for money, brass for progress and trailing stops, slate for the rest, on warm limestone. Dark mode is the same order on deep navy.

The amount field has a Loss button, because phone number pads have no minus key. Errors stay on screen until closed. Phones list 10 trades at a time.

As built: SpotlightCard comes from React Bits (MIT with Commons Clause, licence kept beside it). NumberTicker comes from the owner's portfolio. The tab switcher follows Aceternity's sliding pill, in CSS only. Anek Latin is trimmed to the weights in use, with the rupee sign in its own small file. Startup JavaScript is about 116 kB gzipped, against 262 kB before the revamp. See [ui-research.md](ui-research.md) for the libraries considered.

## Direction, second pass (22 December 2026)

This section replaces the first direction wherever the two disagree. The first pass was rejected as loud, crowded and static.

The trader should feel calm when the page opens. The palette is a quiet harbour, our reading of "Monaco": deep marine ink, limestone paper, a thin brass accent, sea green for gains and terracotta for losses. Bars are slim, with rounded ends, and fade towards the zero line.

Each page shows one thing at a time. The dashboard is a summary strip and one panel with buttons to switch it (Equity, Calendar, Exits, Latest trades), plus a Focus button that hides the strip. Analytics is one panel per question. Import keeps the upload box and switches between history and help. Settings is a list of sections with one open. From 1024 x 672 px up, a page fits the window and only long lists scroll, inside their own panel. Smaller screens scroll naturally, but hold far less.

Motion is short: panels rise in, the equity line draws, amounts count up, the summary strip lights softly under the pointer. All of it stops under reduced motion. The light is React Bits' SpotlightCard. Its other animations need the motion or gsap libraries, so they are left out. Recharts is removed; the charts are plain SVG and CSS. The equity line is reduced to about 600 points while keeping each stretch's high and low, so thousands of trades stay cheap to draw. Screens load on demand.

Not included: backend changes, WebGL, animated backgrounds, a second type family.

# Third pass (22 December 2026)

This replaces the other passes wherever they disagree.

- One dark theme. The light theme and its picker are gone. Colours are more saturated, on deeper navy, with soft shadows and highlights.
- One continuous navigation bar with a sliding highlight, a settings gear and no page name. The logo is a T whose stem is a bookmark ribbon.
- Quick jump (Cmd or Ctrl K), previous and next trade in the drawer, a year view in the calendar, and a button that hides rupee amounts.
- Analytics is rebuilt. Strategies, exits, symbols, sessions and holding time share one explorer: pick a measure, pick a row, read its detail and open its trades. Weekdays are columns in week order. Long and short face each other. The scorecard compares the win rate with the rate needed to break even. Sessions and holding time stay hidden while no trade has an open time.
- An error in one screen shows a message there instead of blanking the app.

# First pass

## What we are building

A redesign of the TradePulse client around one job: a retail trader in India logs their first 100 trades by hand and finds out which habits make or lose money. The dashboard answers four questions in order. Am I making money (net P&L in a solid cobalt block, beside the equity curve)? How did I get here (the trade tape: one bar per trade, up or down, with empty slots left until 100)? Is the edge real (one ruled band of win rate, profit factor, expectancy and drawdown)? What should I change (calendar, exits and strategies)?

Cobalt marks actions and selection. Marigold marks attention. Green and red only ever mean profit and loss, and always travel with a + or − sign. Colour comes from CSS variables, so light and dark are the same components. The typeface is Anek Latin, from the Indian foundry Ek Type, self-hosted, with tabular figures and the ₹ glyph. Charts share a fixed readout instead of a floating tooltip where a chart has a time axis.

The API, data model, query keys, mutations, validation and import flow stay as they are. Existing components keep their props. Two behaviours change: choosing a calendar day opens the ledger filtered to that day in the account's timezone, and ledger rows, calendar days and sort headers work from the keyboard.

## What we are not building

- New backend endpoints, metrics or broker connections.
- Composite scores. The radar chart goes, because its axes were scaled arbitrarily; the exact metrics it listed stay.
- Bulk edit, saved views, or drag-to-select on the equity curve.

## Reference points

- Cumulative P&L beside its ratios: behance.net/gallery/256079075
- One hero number with its reasoning alongside: behance.net/gallery/256937035
- Calendar with weekly totals: dribbble.com/shots/27223766
- Scrubbing that updates a fixed readout: vibrant.design/feed/bf57o19

These informed structure only. No assets or code were copied.

## Acceptance criteria

- Existing behaviour tests pass. Tests change only where this document changes the copy or the radar.
- Type check, lint and production build pass.
- No horizontal page scroll at 390, 768 and 1440 px, in light and dark.
- Body text meets 4.5:1 contrast in both themes.
- Only synthetic data appears in the repository and screenshots.

## v3

The palette, font, shapes and Trades layout above were replaced on 23 December 2026. See [v3-draft.md](v3-draft.md).
