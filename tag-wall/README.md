# Toaster Tag Wall (standalone)

Full-page version of the Home page Tag Wall (spray, fat marker, toast/Cybertruck stamps, glitch brush, download your tag).

- Page: https://therapytoaster.github.io/tt-live/tag-wall/
- `index.html`: standalone page (desktop + touch). Wall code copied from the Home `#ttpw-root` block; the Squarespace fit/dock helpers are removed.
- `arcade-card.js`: ARTcade featured card (same pattern as summer/ and toasty-bros/); inserts under the Toasty Bros card and opens the page in the overlay player.
- `arcade-thumb.jpg`: 1280x720 card thumbnail.
- `tag-preview.js`: animated card preview (canvas): sprays "MR. TOASTY" on the wall texture with the wall's own spray / glitch brush / toast + Cybertruck stamp code, holds, glitches out, loops. Loaded lazily by `arcade-card.js`; prefers-reduced-motion / Save-Data show the finished tag still; pauses off screen.
