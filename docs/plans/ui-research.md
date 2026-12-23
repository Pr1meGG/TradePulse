# UI library research

Side quest from 22 December 2026. Sizes are minified and gzipped, as measured by the research agent. They exclude React.

## Adopted

- **Anek Latin, trimmed.** Two files, about 66 kB, replace two of 186 kB.
- **Errors that stay until closed**, in our own toast store. Sonner (MIT, 9.7 kB) was not needed for this.
- **Arrow keys on the distribution bars.**
- **Previous and next in the trade drawer**, to review trades in a row.
- **Hide amounts**, one switch that masks rupees when sharing a screen.
- **Year view in the calendar**, our own grid in gain and loss colours. The idea is Kibo UI's Contribution Graph.
- **Quick jump with Cmd or Ctrl K.** cmdk (MIT, 21.6 kB), loaded on first use.

## Left out

- **motion:** about 57 kB for effects CSS already covers.
- **Recharts-based kits such as evilcharts:** Recharts was the largest part of the old bundle.
- **beUI Returns Calendar:** it compounds percentages, which is wrong for rupee amounts.
- **Source Serif 4 for headings:** it renders well, but adds a second type family.
