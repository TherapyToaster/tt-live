# ttxmas — Home Christmas theme (with Toaster Town)

Seasonal, date-gated add-on for therapytoaster.com Home. v2 adds real on-brand
snowfall (white / soft-yellow #FFD400 flakes, a few cyan/red glitch flakes with
a slight RGB split, pixel squares) on top of the toast-crumb and skull bits.

- Runs only on `/` and `/home`.
- Hides and does not run on or after `2027-01-01T00:00:00` America/New_York (`2027-01-01T05:00:00Z`).
- CSS prefix: `ttxmas-`.
- Paste the boot tag from `/workspace/xmas-home/boot.html` at the end of the main Home code block, after `<!-- tt-home-tiles END -->`. Do not paste into the Tag Wall block (`ttpw-root`).
- Preview force: `?ttxmas=1` (run even after cutoff) or `?ttxmas=park` (park the sleigh for screenshots).
- `prefers-reduced-motion`: no snowfall, sleigh parked, lights stay on (no twinkle).
- Visible text says "Twitter" where social labels appear (none added here). Banner links to `/town`.
- Snow is one canvas, pointer-events none, ~40 particles desktop / ~20 mobile, pauses when the tab is hidden, mix-blend screen so flakes stay readable over UI cards.

This folder is loaded by a small boot tag so the hourly Latest-from-Twitter (TT48 embed) patches in the middle of the Home block are untouched.

## v3 (xmas-v3.js) — banner docked above the header, ticker visible
`xmas-v3.js` is a NEW file (xmas.js stays untouched, still what pinned older Home versions load). The Merry Toastmas strip stays at the very top of Home; the Squarespace header (caution-stripe ticker + logo + menu) is docked directly under it with `html.ttxmas-on #header{top:var(--ttxmas-root-h)}` (height measured in JS, with 62px/44px CSS fallbacks). Phones get a slimmer strip. Boot tag in the Home MAIN block loads `home-xmas/xmas-v3.js` at the pinned commit (patched by /workspace/gallery-home/apply_gallery_home.py).
