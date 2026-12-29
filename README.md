# Cram QA evidence — Usage meter clipped under sticky ASK block

Screenshots and measurements for the bug report on
[ajayjetty/cram-staging](https://github.com/ajayjetty/cram-staging) (Cram demo, `pnpm demo`,
`demo@example.com`, Chromium via Puppeteer, device scale factor 2).

`usage-meter/`:

| File | What it shows |
| --- | --- |
| `usage-desktop-full.png` | 1440×900, `/app`, "This chat" panel: Usage line ("$0.00 of $49.00 used this month / 0%") is cut off under the sticky ASK block. |
| `usage-desktop-zoom.png` | Crop of the panel around the Usage row: only the bottom pixels of the text are visible; the progress bar shows. |
| `usage-folded-full.png` | 1440×900 after folding ASK ("ASK ▸"): the Usage line is still covered by 12 px. |
| `usage-mobile-full.png` | 375×812, "This chat" sheet opened: same clipped Usage line under Notes. |
| `usage-mobile-zoom.png` | Crop of the mobile sheet at the same row. |
| `usage-mobile-scrolled-bottom.png` | 375×812, sheet scrolled to its maximum (63 px): the Usage meter disappears completely behind the sticky ASK block. |
| `usage-probe.json` / `usage-probe.log` | Rectangles and hit-test results from `probe-usage.mjs`, `probe-fold.mjs`, `probe-usage-scroll.mjs`. |

Key measurements (CSS px):

- 1440×900, fresh load, Ask expanded: scroller `y=53`, sticky ASK block `y=69..397` (h=328),
  Usage section `y=385..413`; overlap = 12 px. Text line `y=385..403` (18 px): top 12 px covered,
  `document.elementFromPoint` at the text's vertical middle hits the sticky `DIV`, not the text.
  Scroller `scrollHeight == clientHeight == 847`, so the panel cannot be scrolled to reveal it.
- 1440×900, Ask folded: sticky `y=69..129` (h=60), Usage `y=117..145`; overlap = 12 px again.
- 375×812: sticky `y=69..397`, Usage `y=385..413`; overlap = 12 px. Max scroll 63 px moves Usage
  to `y=322..350`, entirely behind the sticky block (`fullyCovered: true`).

Cause: `client/src/shell/Panel.tsx` line 275 scroller has `px-4 py-4`; line 280 sticky wrapper has
`sticky top-0 -mx-4 -mt-4 mb-1 ... px-4 pt-4`. The negative `-mt-4` pulls the block up in flow, but
the sticky box still lays out from the scrollport's padded top, so its box extends 12 px over the
next sibling (`<UsageMeter />`, rendered first in `rest` from `Shell.tsx` line 434).
